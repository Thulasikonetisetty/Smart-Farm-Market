from datetime import date, timedelta
import json
from typing import Any, Dict, List, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.config import Settings, get_settings
from app.core.security import get_current_user
from app.db.database import LocalSQLiteStore, get_db, utc_now_iso
from app.models.schemas import MarketPriceCreate
from app.services.agmarknet import fetch_official_agmarknet_prices
from app.services.geo import estimate_road_distance_km, haversine_km, resolve_coordinates

router = APIRouter(tags=["Markets & Prices"])


@router.get("/crops")
def list_crops(db: LocalSQLiteStore = Depends(get_db)):
    crops = db.fetch_all("SELECT * FROM crops WHERE is_active = 1 ORDER BY name ASC")
    return {"crops": crops}


@router.get("/markets")
def list_markets(
    state: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    crop_name: Optional[str] = Query(default=None),
    origin_district: Optional[str] = Query(default=None),
    origin_state: Optional[str] = Query(default=None),
    origin_lat: Optional[float] = Query(default=None),
    origin_lng: Optional[float] = Query(default=None),
    db: LocalSQLiteStore = Depends(get_db),
):
    conditions = ["is_active = 1"]
    params: List[Any] = []
    if state:
        conditions.append("LOWER(state) LIKE ?")
        params.append(f"%{state.strip().lower()}%")
    if district:
        conditions.append("LOWER(district) LIKE ?")
        params.append(f"%{district.strip().lower()}%")

    markets = db.fetch_all(
        f"SELECT * FROM markets WHERE {' AND '.join(conditions)} ORDER BY state, district, name",
        tuple(params),
    )

    if crop_name:
        target = crop_name.strip().lower()
        markets = [
            m
            for m in markets
            if any(target in c.lower() for c in (m.get("supported_crops") or []))
        ]

    origin_coords = resolve_coordinates(
        district=origin_district,
        location_text=origin_state,
        latitude=origin_lat,
        longitude=origin_lng,
    )

    # Attach latest verified price for requested crop (or latest verified prices count) without fabricating
    for m in markets:
        if origin_coords:
            straight = haversine_km(
                origin_coords[0], origin_coords[1], m["latitude"], m["longitude"]
            )
            m["distance_km"] = estimate_road_distance_km(straight)
        else:
            m["distance_km"] = None

        if crop_name:
            latest_price = db.fetch_one(
                """
                SELECT modal_price_per_quintal, min_price_per_quintal, max_price_per_quintal,
                       price_date, source_type, source_name, verification_status
                FROM market_prices
                WHERE market_id = ?
                  AND LOWER(crop_name) = LOWER(?)
                  AND verification_status = 'verified'
                  AND source_type != 'illustrative_sample'
                ORDER BY price_date DESC, updated_at DESC
                LIMIT 1
                """,
                (m["id"], crop_name.strip()),
            )
            m["latest_verified_price"] = latest_price
        else:
            m["latest_verified_price"] = None

    if origin_coords:
        markets.sort(key=lambda item: item["distance_km"] if item["distance_km"] is not None else 99999)

    return {
        "markets": markets,
        "count": len(markets),
        "origin_coordinates": (
            {"latitude": origin_coords[0], "longitude": origin_coords[1]}
            if origin_coords
            else None
        ),
    }


@router.get("/markets/prices")
def compare_market_prices(
    crop_name: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    market: Optional[str] = Query(default=None),
    include_unverified: bool = Query(default=False),
    fetch_official: bool = Query(default=False),
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: LocalSQLiteStore = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    statuses = ("verified", "pending") if include_unverified else ("verified",)
    placeholders = ",".join("?" for _ in statuses)
    conditions = [f"mp.verification_status IN ({placeholders})"]
    params: List[Any] = [*statuses]

    if crop_name:
        conditions.append("LOWER(mp.crop_name) = LOWER(?)")
        params.append(crop_name.strip())
    if state:
        conditions.append("LOWER(m.state) LIKE ?")
        params.append(f"%{state.strip().lower()}%")
    if district:
        conditions.append("LOWER(m.district) LIKE ?")
        params.append(f"%{district.strip().lower()}%")
    if market:
        market_pattern = f"%{market.strip().lower()}%"
        conditions.append(
            "(LOWER(m.name) LIKE ? OR LOWER(COALESCE(m.agmarknet_market_name, '')) LIKE ?)"
        )
        params.extend([market_pattern, market_pattern])

    imported_conditions = ["1 = 1"]
    imported_params: List[Any] = []
    if crop_name:
        imported_conditions.append("LOWER(ip.crop_name) = LOWER(?)")
        imported_params.append(crop_name.strip())
    if state:
        imported_conditions.append("LOWER(ip.state) LIKE ?")
        imported_params.append(f"%{state.strip().lower()}%")
    if district:
        imported_conditions.append("LOWER(ip.district) LIKE ?")
        imported_params.append(f"%{district.strip().lower()}%")
    if market:
        imported_conditions.append("LOWER(ip.market_name) LIKE ?")
        imported_params.append(f"%{market.strip().lower()}%")

    legacy_count = db.fetch_one(
        f"""
        SELECT
          COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN mp.verification_status = 'verified' THEN 1 ELSE 0 END), 0) AS verified,
          COALESCE(SUM(CASE WHEN mp.verification_status != 'verified' THEN 1 ELSE 0 END), 0) AS pending
        FROM market_prices mp
        JOIN markets m ON mp.market_id = m.id
        WHERE {' AND '.join(conditions)}
        """,
        tuple(params),
    )
    imported_count = db.fetch_one(
        f"SELECT COUNT(*) AS total FROM imported_market_prices ip WHERE {' AND '.join(imported_conditions)}",
        tuple(imported_params),
    )["total"]
    total_count = legacy_count["total"] + imported_count
    fetch_limit = offset + limit

    db_prices = db.fetch_all(
        f"""
        SELECT
          mp.*,
          m.name AS market_name,
          m.name_te AS market_name_te,
          m.market_type,
          m.state,
          m.district,
          m.latitude,
          m.longitude,
          'INR/quintal' AS price_unit,
          mp.updated_at AS last_updated,
          NULL AS imported_at,
          NULL AS source_file
        FROM market_prices mp
        JOIN markets m ON mp.market_id = m.id
        WHERE {' AND '.join(conditions)}
        ORDER BY mp.price_date DESC, mp.updated_at DESC, mp.modal_price_per_quintal DESC
        LIMIT ?
        """,
        (*params, fetch_limit),
    )
    imported_prices = db.fetch_all(
        f"""
        SELECT
          ip.id, ip.market_id, ip.crop_id, ip.crop_name, ip.variety, ip.grade,
          ip.min_price_per_quintal, ip.max_price_per_quintal, ip.modal_price_per_quintal,
          ip.price_date, ip.price_unit, ip.source_type, ip.source_name,
          ip.verification_status, ip.imported_at, ip.imported_at AS last_updated,
          ip.imported_at AS created_at, ip.imported_at AS updated_at,
          ip.source_file, COALESCE(m.name, ip.market_name) AS market_name,
          m.name_te AS market_name_te, COALESCE(m.market_type, 'Unmapped market') AS market_type,
          ip.state, ip.district, m.latitude, m.longitude
        FROM imported_market_prices ip
        LEFT JOIN markets m ON ip.market_id = m.id
        WHERE {' AND '.join(imported_conditions)}
        ORDER BY ip.price_date DESC, ip.imported_at DESC, ip.modal_price_per_quintal DESC
        LIMIT ?
        """,
        (*imported_params, fetch_limit),
    )
    db_prices.extend(imported_prices)
    db_prices.sort(
        key=lambda row: (
            row["price_date"],
            row.get("updated_at") or "",
            float(row["modal_price_per_quintal"]),
        ),
        reverse=True,
    )
    page_prices = db_prices[offset : offset + limit]

    official_feed = (
        fetch_official_agmarknet_prices(
            settings=settings,
            commodity=crop_name,
            state=state,
            district=district,
        )
        if fetch_official
        else {
            "status": "configured" if settings.agmarknet_configured else "unavailable",
            "status_code": "configured" if settings.agmarknet_configured else "not_configured",
            "configured": settings.agmarknet_configured,
            "source_name": "AGMARKNET (data.gov.in)",
            "message": (
                "Official AGMARKNET API key is configured. Pass fetch_official=true or sync from Admin Dashboard."
                if settings.agmarknet_configured
                else "Official AGMARKNET / data.gov.in API key is not configured. Showing stored verified, submitted, and clearly labeled imported CSV records; no synthetic prices are generated."
            ),
            "records": [],
        }
    )

    return {
        "prices": page_prices,
        "official_live_records": official_feed.get("records", []),
        "official_api_status": {
            "status": official_feed["status"],
            "status_code": official_feed.get("status_code"),
            "configured": official_feed["configured"],
            "source_name": official_feed["source_name"],
            "message": official_feed["message"],
            "record_count": official_feed.get("record_count", len(official_feed.get("records", []))),
            "http_status": official_feed.get("http_status"),
        },
        "data_available": total_count > 0 or len(official_feed.get("records", [])) > 0,
        "pagination": {
            "total": total_count,
            "limit": limit,
            "offset": offset,
            "has_more": total_count > offset + len(page_prices),
        },
        "provenance_summary": {
            "verified_records": legacy_count["verified"],
            "unverified_or_pending_records": legacy_count["pending"],
            "imported_csv_records": imported_count,
            "official_api_records": len(official_feed.get("records", [])),
        },
    }


@router.get("/markets/trends")
def get_price_trends(
    crop_name: str = Query(...),
    market_ids: Optional[str] = Query(default=None, description="Comma-separated market IDs"),
    days: int = Query(default=30, ge=1, le=365),
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    db: LocalSQLiteStore = Depends(get_db),
):
    end_dt = end_date or date.today()
    start_dt = start_date or (end_dt - timedelta(days=days))

    conditions = [
        "LOWER(ph.crop_name) = LOWER(?)",
        "ph.verification_status = 'verified'",
        "ph.source_type != 'illustrative_sample'",
        "ph.recorded_date >= ?",
        "ph.recorded_date <= ?",
    ]
    params: List[Any] = [crop_name.strip(), start_dt.isoformat(), end_dt.isoformat()]

    if market_ids:
        id_list = [mid.strip() for mid in market_ids.split(",") if mid.strip()]
        if id_list:
            placeholders = ",".join("?" for _ in id_list)
            conditions.append(f"ph.market_id IN ({placeholders})")
            params.extend(id_list)

    rows = db.fetch_all(
        f"""
        SELECT
          ph.*,
          m.name AS market_name,
          m.district,
          m.state
        FROM price_history ph
        JOIN markets m ON ph.market_id = m.id
        WHERE {' AND '.join(conditions)}
        ORDER BY ph.recorded_date ASC
        """,
        tuple(params),
    )

    return {
        "crop_name": crop_name,
        "start_date": start_dt.isoformat(),
        "end_date": end_dt.isoformat(),
        "data_available": len(rows) > 0,
        "message": (
            f"Loaded {len(rows)} verified historical price points."
            if rows
            else f"No verified historical price records are available yet for '{crop_name}' in the selected range. Verified AGMARKNET syncs or Admin-verified mandi entries will appear here automatically."
        ),
        "history": rows,
    }


@router.post("/markets/prices/submit", status_code=status.HTTP_201_CREATED)
def submit_manual_market_price(
    payload: MarketPriceCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    """
    Allows registered users to submit a local mandi price report for admin verification.
    Non-admin submissions are strictly marked 'manual_unverified' / 'pending' until verified by an Admin.
    """
    market = db.fetch_one("SELECT * FROM markets WHERE id = ?", (payload.market_id,))
    if not market:
        raise HTTPException(status_code=404, detail="Selected market not found.")

    crop = db.fetch_one(
        "SELECT id FROM crops WHERE LOWER(name) = LOWER(?)", (payload.crop_name.strip(),)
    )

    is_admin = current_user["role"] == "admin"
    source_type = payload.source_type if is_admin else "manual_unverified"
    verification_status = "verified" if is_admin else "pending"
    source_name = (
        payload.source_name
        if is_admin
        else f"User Submitted Report ({current_user['email']}) - Pending Verification"
    )
    now = utc_now_iso()
    price_id = str(uuid.uuid4())

    db.execute(
        """
        INSERT INTO market_prices (
          id, market_id, crop_id, crop_name, variety,
          min_price_per_quintal, max_price_per_quintal, modal_price_per_quintal,
          price_date, source_type, source_name, verification_status,
          recorded_by, verified_by, verified_at, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            price_id,
            payload.market_id,
            crop["id"] if crop else None,
            payload.crop_name.strip(),
            payload.variety.strip(),
            payload.min_price_per_quintal,
            payload.max_price_per_quintal,
            payload.modal_price_per_quintal,
            payload.price_date.isoformat(),
            source_type,
            source_name,
            verification_status,
            current_user["id"],
            current_user["id"] if is_admin else None,
            now if is_admin else None,
            payload.notes or "",
            now,
            now,
        ),
    )

    created = db.fetch_one("SELECT * FROM market_prices WHERE id = ?", (price_id,))
    db.execute(
        """
        INSERT INTO price_audit_logs (id, market_price_id, actor_user_id, actor_email, action, previous_data, new_data, reason, created_at)
        VALUES (?, ?, ?, ?, 'created', NULL, ?, ?, ?)
        """,
        (
            str(uuid.uuid4()),
            price_id,
            current_user["id"],
            current_user["email"],
            json.dumps(created),
            "Admin entry" if is_admin else "Submitted for admin verification",
            now,
        ),
    )
    return {"price": created}
