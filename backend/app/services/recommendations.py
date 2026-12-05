from datetime import date, datetime
from typing import Any, Dict, List, Optional

from app.core.config import Settings
from app.db.database import LocalSQLiteStore
from app.services.geo import estimate_road_distance_km, haversine_km, resolve_coordinates
from app.services.transport import calculate_transport_estimate


def recommend_best_markets(
    db: LocalSQLiteStore,
    settings: Settings,
    crop_name: str,
    quantity_kg: float,
    origin_state: str,
    origin_district: str,
    vehicle_type: str,
    origin_latitude: Optional[float] = None,
    origin_longitude: Optional[float] = None,
    custom_rate_per_km: Optional[float] = None,
    other_expenses_per_quintal: float = 45.0,
    max_distance_km: Optional[float] = None,
    include_unverified: bool = False,
) -> Dict[str, Any]:
    """
    Compare markets and rank by Estimated Net Return:
      Estimated Revenue = Selling Price (INR/quintal) * Quantity (quintals)
      Estimated Net Return = Estimated Revenue - Transportation Expenses - Other Expenses
    Refuses to recommend when verified or fresh price data is missing.
    """
    origin_coords = resolve_coordinates(
        district=origin_district,
        location_text=f"{origin_district}, {origin_state}",
        latitude=origin_latitude,
        longitude=origin_longitude,
    )

    missing_reasons: List[str] = []
    if origin_coords is None:
        missing_reasons.append(
            f"Coordinates could not be resolved for '{origin_district}, {origin_state}'. "
            "Please provide origin latitude/longitude or choose a supported district."
        )

    markets = db.fetch_all("SELECT * FROM markets WHERE is_active = 1")
    if not markets:
        missing_reasons.append("No active markets are registered in the system.")

    # Load latest price per market for the requested crop
    allowed_statuses = ("verified", "pending") if include_unverified else ("verified",)
    placeholders = ",".join("?" for _ in allowed_statuses)
    price_rows = db.fetch_all(
        f"""
        SELECT * FROM market_prices
        WHERE LOWER(crop_name) = LOWER(?)
          AND verification_status IN ({placeholders})
          AND source_type != 'illustrative_sample'
        ORDER BY price_date DESC, updated_at DESC
        """,
        (crop_name, *allowed_statuses),
    )
    imported_price_rows = db.fetch_all(
        """
        SELECT *
        FROM imported_market_prices
        WHERE LOWER(crop_name) = LOWER(?)
          AND market_id IS NOT NULL
          AND price_unit = 'INR/quintal'
        ORDER BY price_date DESC, imported_at DESC
        """,
        (crop_name,),
    )
    imported_price_count = db.fetch_one(
        "SELECT COUNT(*) AS total FROM imported_market_prices WHERE LOWER(crop_name) = LOWER(?)",
        (crop_name,),
    )["total"]
    price_rows.extend(imported_price_rows)
    price_rows.sort(
        key=lambda row: (
            row["price_date"],
            row.get("updated_at") or row.get("imported_at") or "",
        ),
        reverse=True,
    )

    latest_price_by_market: Dict[str, Dict[str, Any]] = {}
    for row in price_rows:
        m_id = row["market_id"]
        if m_id not in latest_price_by_market:
            latest_price_by_market[m_id] = row

    if not latest_price_by_market:
        if imported_price_count:
            missing_reasons.append(
                f"Imported CSV prices for '{crop_name}' exist, but none match an existing market "
                "with stored coordinates. Market coordinates are never inferred from CSV locations."
            )
        else:
            missing_reasons.append(
                f"No verified prices or imported CSV records linked to an existing market with coordinates "
                f"are currently available for '{crop_name}'. "
                "Connect the official AGMARKNET / data.gov.in API key or have an administrator verify mandi prices."
            )

    if origin_coords is None or not latest_price_by_market:
        return {
            "recommendation_available": False,
            "crop_name": crop_name,
            "quantity_kg": quantity_kg,
            "quantity_quintals": round(quantity_kg / 100.0, 2),
            "origin": {"state": origin_state, "district": origin_district},
            "missing_reasons": missing_reasons,
            "recommended_market": None,
            "ranked_markets": [],
            "excluded_markets": [],
        }

    # Buyer demand: count active purchase requests for this crop by district
    demand_rows = db.fetch_all(
        """
        SELECT cl.pickup_district AS district, COUNT(pr.id) AS active_requests
        FROM purchase_requests pr
        JOIN crop_listings cl ON pr.listing_id = cl.id
        WHERE LOWER(cl.crop_name) = LOWER(?)
          AND pr.status IN ('pending', 'accepted')
        GROUP BY LOWER(cl.pickup_district)
        """,
        (crop_name,),
    )
    demand_by_district = {
        (r.get("district") or "").lower(): int(r.get("active_requests") or 0)
        for r in demand_rows
    }

    today = date.today()
    quintals = quantity_kg / 100.0
    ranked: List[Dict[str, Any]] = []
    excluded: List[Dict[str, Any]] = []

    for market in markets:
        m_id = market["id"]
        price = latest_price_by_market.get(m_id)
        if not price:
            excluded.append(
                {
                    "market_id": m_id,
                    "market_name": market["name"],
                    "reason": f"No verified price quote available for {crop_name}.",
                }
            )
            continue

        try:
            price_dt = datetime.strptime(price["price_date"], "%Y-%m-%d").date()
            age_days = (today - price_dt).days
        except ValueError:
            age_days = 999

        if age_days > settings.price_freshness_max_days:
            excluded.append(
                {
                    "market_id": m_id,
                    "market_name": market["name"],
                    "reason": (
                        f"Price data is outdated ({age_days} days old; max allowed is "
                        f"{settings.price_freshness_max_days} days, last updated {price['price_date']})."
                    ),
                }
            )
            continue

        straight_km = haversine_km(
            origin_coords[0], origin_coords[1], market["latitude"], market["longitude"]
        )
        road_km = estimate_road_distance_km(straight_km)
        if max_distance_km is not None and road_km > max_distance_km:
            excluded.append(
                {
                    "market_id": m_id,
                    "market_name": market["name"],
                    "reason": f"Distance ({road_km} km) exceeds max distance filter ({max_distance_km} km).",
                }
            )
            continue

        transport = calculate_transport_estimate(
            quantity_kg=quantity_kg,
            vehicle_type=vehicle_type,
            distance_km=road_km,
            custom_rate_per_km=custom_rate_per_km,
        )

        selling_price = float(price["modal_price_per_quintal"])
        estimated_revenue = round(selling_price * quintals, 2)
        transportation_expense = float(transport["estimated_total_cost"])
        other_expenses = round(other_expenses_per_quintal * quintals, 2)
        estimated_net_return = round(
            estimated_revenue - transportation_expense - other_expenses, 2
        )

        district_demand = demand_by_district.get(market["district"].lower(), 0)

        ranked.append(
            {
                "market_id": m_id,
                "market_name": market["name"],
                "market_name_te": market.get("name_te"),
                "market_type": market["market_type"],
                "state": market["state"],
                "district": market["district"],
                "distance_km": road_km,
                "selling_price_per_quintal": selling_price,
                "min_price_per_quintal": float(price["min_price_per_quintal"]),
                "max_price_per_quintal": float(price["max_price_per_quintal"]),
                "estimated_revenue": estimated_revenue,
                "transportation_expense": transportation_expense,
                "other_expenses": other_expenses,
                "estimated_net_return": estimated_net_return,
                "trips_required": transport["trips_required"],
                "buyer_demand_requests": district_demand,
                "data_source": price["source_name"],
                "source_type": price["source_type"],
                "verification_status": price["verification_status"],
                "price_date": price["price_date"],
                "last_updated": (
                    price.get("imported_at")
                    or price.get("updated_at")
                    or price["price_date"]
                ),
                "age_days": age_days,
            }
        )

    if not ranked:
        missing_reasons.append(
            f"All candidate markets were excluded due to missing, outdated (>{settings.price_freshness_max_days} days), or filtered price data."
        )
        return {
            "recommendation_available": False,
            "crop_name": crop_name,
            "quantity_kg": quantity_kg,
            "quantity_quintals": round(quintals, 2),
            "origin": {"state": origin_state, "district": origin_district},
            "missing_reasons": missing_reasons,
            "recommended_market": None,
            "ranked_markets": [],
            "excluded_markets": excluded,
        }

    ranked.sort(key=lambda r: (r["estimated_net_return"], r["buyer_demand_requests"]), reverse=True)
    return {
        "recommendation_available": True,
        "crop_name": crop_name,
        "quantity_kg": quantity_kg,
        "quantity_quintals": round(quintals, 2),
        "origin": {
            "state": origin_state,
            "district": origin_district,
            "latitude": origin_coords[0],
            "longitude": origin_coords[1],
        },
        "formulas": {
            "estimated_revenue": "Selling Price (INR/quintal) × Quantity (quintals)",
            "estimated_net_return": "Estimated Revenue - Transportation Expenses - Other Expenses",
        },
        "recommended_market": ranked[0],
        "ranked_markets": ranked,
        "excluded_markets": excluded,
        "missing_reasons": [],
    }
