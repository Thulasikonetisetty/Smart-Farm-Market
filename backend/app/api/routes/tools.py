import json
from typing import Any, Dict, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException

from app.core.config import Settings, get_settings
from app.core.security import get_current_user, get_optional_user
from app.db.database import LocalSQLiteStore, get_db, utc_now_iso
from app.models.schemas import RecommendationRequest, TransportEstimateRequest
from app.services.geo import estimate_road_distance_km, haversine_km, resolve_coordinates
from app.services.recommendations import recommend_best_markets
from app.services.transport import VEHICLE_PROFILES, calculate_transport_estimate

router = APIRouter(prefix="/tools", tags=["Market Tools & Recommendations"])


@router.get("/vehicles")
def list_vehicle_profiles():
    return {
        "vehicles": [
            {"id": key, **value} for key, value in VEHICLE_PROFILES.items()
        ]
    }


@router.post("/transport-estimate")
def estimate_transportation_cost(
    payload: TransportEstimateRequest,
    db: LocalSQLiteStore = Depends(get_db),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    destination_name = payload.destination_market_name or "Custom Destination"
    market = None
    if payload.market_id:
        market = db.fetch_one("SELECT * FROM markets WHERE id = ?", (payload.market_id,))
        if not market:
            raise HTTPException(status_code=404, detail="Selected market not found.")
        destination_name = market["name"]

    distance_km = payload.distance_km
    distance_source = "user_entered"

    if distance_km is None:
        if market is None:
            raise HTTPException(
                status_code=400,
                detail="Please enter distance_km or select a destination market with known coordinates.",
            )
        origin_coords = resolve_coordinates(
            district=payload.origin_district,
            location_text=payload.origin_location,
            latitude=payload.origin_latitude,
            longitude=payload.origin_longitude,
        )
        if origin_coords is None:
            raise HTTPException(
                status_code=400,
                detail=(
                    f"Could not automatically resolve coordinates for '{payload.origin_location}'. "
                    "Please enter the distance in km manually or specify a district name."
                ),
            )
        straight = haversine_km(
            origin_coords[0], origin_coords[1], market["latitude"], market["longitude"]
        )
        distance_km = estimate_road_distance_km(straight)
        distance_source = "haversine_with_road_factor_1.22"

    try:
        result = calculate_transport_estimate(
            quantity_kg=payload.quantity_kg,
            vehicle_type=payload.vehicle_type,
            distance_km=distance_km,
            custom_rate_per_km=payload.custom_rate_per_km,
            loading_unloading_fee=payload.loading_unloading_fee,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    result["origin_location"] = payload.origin_location
    result["destination_market_name"] = destination_name
    result["market_id"] = payload.market_id
    result["distance_source"] = distance_source

    if payload.save_estimate and current_user is not None:
        est_id = str(uuid.uuid4())
        db.execute(
            """
            INSERT INTO transportation_estimates (
              id, user_id, origin_location, market_id, destination_market_name,
              quantity_kg, vehicle_type, distance_km, rate_per_km, loading_unloading_fee,
              trips_required, estimated_total_cost, assumptions, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                est_id,
                current_user["id"],
                payload.origin_location,
                payload.market_id,
                destination_name,
                payload.quantity_kg,
                payload.vehicle_type,
                result["distance_km"],
                result["rate_per_km"],
                result["loading_unloading_fee"],
                result["trips_required"],
                result["estimated_total_cost"],
                json.dumps(result["assumptions"]),
                utc_now_iso(),
            ),
        )
        result["estimate_id"] = est_id

    return {"estimate": result}


@router.get("/transport-estimates/my")
def my_transport_estimates(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    rows = db.fetch_all(
        """
        SELECT * FROM transportation_estimates
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT 25
        """,
        (current_user["id"],),
    )
    return {"estimates": rows}


@router.post("/recommendations")
def get_market_recommendations(
    payload: RecommendationRequest,
    db: LocalSQLiteStore = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    return recommend_best_markets(
        db=db,
        settings=settings,
        crop_name=payload.crop_name,
        quantity_kg=payload.quantity_kg,
        origin_state=payload.origin_state,
        origin_district=payload.origin_district,
        vehicle_type=payload.vehicle_type,
        origin_latitude=payload.origin_latitude,
        origin_longitude=payload.origin_longitude,
        custom_rate_per_km=payload.custom_rate_per_km,
        other_expenses_per_quintal=payload.other_expenses_per_quintal,
        max_distance_km=payload.max_distance_km,
        include_unverified=payload.include_unverified,
    )
