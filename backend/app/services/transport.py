import math
from typing import Any, Dict, Optional

VEHICLE_PROFILES: Dict[str, Dict[str, Any]] = {
    "auto_pickup": {
        "label": "Mini Pickup / Auto (up to 1,000 kg)",
        "label_te": "మినీ పికప్ / ఆటో (1,000 కిలోల వరకు)",
        "capacity_kg": 1000.0,
        "default_rate_per_km": 18.0,
        "base_loading_fee": 250.0,
    },
    "tractor_trolley": {
        "label": "Tractor Trolley (up to 3,500 kg)",
        "label_te": "ట్రాక్టర్ ట్రాలీ (3,500 కిలోల వరకు)",
        "capacity_kg": 3500.0,
        "default_rate_per_km": 28.0,
        "base_loading_fee": 450.0,
    },
    "lcv_3ton": {
        "label": "Light Commercial Truck / DCM (up to 4,500 kg)",
        "label_te": "లైట్ కమర్షియల్ ట్రక్ / DCM (4,500 కిలోల వరకు)",
        "capacity_kg": 4500.0,
        "default_rate_per_km": 34.0,
        "base_loading_fee": 600.0,
    },
    "medium_truck_10ton": {
        "label": "Medium Truck (up to 10,000 kg)",
        "label_te": "మీడియం ట్రక్ (10,000 కిలోల వరకు)",
        "capacity_kg": 10000.0,
        "default_rate_per_km": 52.0,
        "base_loading_fee": 1100.0,
    },
}


def calculate_transport_estimate(
    quantity_kg: float,
    vehicle_type: str,
    distance_km: float,
    custom_rate_per_km: Optional[float] = None,
    loading_unloading_fee: Optional[float] = None,
) -> Dict[str, Any]:
    """
    Calculate transparent, adjustable transportation cost estimates.
    Returns exact breakdown and explicit assumptions.
    """
    profile = VEHICLE_PROFILES.get(vehicle_type)
    if not profile:
        raise ValueError(f"Unsupported vehicle type: {vehicle_type}")

    capacity_kg = float(profile["capacity_kg"])
    trips_required = max(1, math.ceil(quantity_kg / capacity_kg))
    rate_per_km = float(
        custom_rate_per_km if custom_rate_per_km is not None else profile["default_rate_per_km"]
    )
    per_trip_loading = float(
        loading_unloading_fee
        if loading_unloading_fee is not None
        else profile["base_loading_fee"]
    )

    # One-way haul charge per trip + loading/unloading per trip
    haulage_cost = round(distance_km * rate_per_km * trips_required, 2)
    total_loading_fee = round(per_trip_loading * trips_required, 2)
    estimated_total_cost = round(haulage_cost + total_loading_fee, 2)
    quintals = quantity_kg / 100.0
    cost_per_quintal = round(estimated_total_cost / quintals, 2) if quintals > 0 else 0.0

    return {
        "is_estimate": True,
        "vehicle_type": vehicle_type,
        "vehicle_label": profile["label"],
        "vehicle_capacity_kg": capacity_kg,
        "quantity_kg": round(quantity_kg, 2),
        "quantity_quintals": round(quintals, 2),
        "distance_km": round(distance_km, 2),
        "trips_required": trips_required,
        "rate_per_km": round(rate_per_km, 2),
        "haulage_cost": haulage_cost,
        "loading_unloading_fee": total_loading_fee,
        "estimated_total_cost": estimated_total_cost,
        "cost_per_quintal": cost_per_quintal,
        "assumptions": {
            "rate_per_km_inr": round(rate_per_km, 2),
            "loading_unloading_per_trip_inr": round(per_trip_loading, 2),
            "vehicle_capacity_kg": capacity_kg,
            "road_distance_note": "Estimated road distance includes a 1.22x winding factor when calculated from coordinates unless manually overridden.",
            "disclaimer": "This is an indicative cost estimate based on editable assumptions. Actual freight rates vary by season, fuel price, and road conditions.",
        },
    }
