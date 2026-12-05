import math
from typing import Dict, Optional, Tuple

# Reference coordinates for key agricultural districts in India (for origin distance estimates)
DISTRICT_COORDINATES: Dict[str, Tuple[float, float]] = {
    "guntur": (16.3067, 80.4365),
    "vijayawada": (16.5062, 80.6480),
    "krishna": (16.6100, 80.7214),
    "ntr": (16.5062, 80.6480),
    "ntr (krishna)": (16.5062, 80.6480),
    "kurnool": (15.8281, 78.0373),
    "annamayya": (13.5503, 78.5029),
    "madanapalle": (13.5503, 78.5029),
    "chittoor": (13.2172, 79.1003),
    "tirupati": (13.6288, 79.4192),
    "anantapur": (14.6819, 77.6006),
    "kadapa": (14.4673, 78.8242),
    "nellore": (14.4426, 79.9865),
    "prakasam": (15.5057, 80.0499),
    "ongole": (15.5057, 80.0499),
    "east godavari": (17.0005, 81.8040),
    "west godavari": (16.7107, 81.0952),
    "visakhapatnam": (17.6868, 83.2185),
    "srikakulam": (18.2949, 83.8938),
    "warangal": (17.9689, 79.5941),
    "hanumakonda": (18.0000, 79.5500),
    "nizamabad": (18.6725, 78.0941),
    "hyderabad": (17.3850, 78.4867),
    "rangareddy": (17.2403, 78.4294),
    "khammam": (17.2473, 80.1514),
    "nalgonda": (17.0575, 79.2684),
    "karimnagar": (18.4386, 79.1288),
    "mahabubnagar": (16.7488, 78.0035),
    "adilabad": (19.6641, 78.5320),
    "siddipet": (18.1019, 78.8520),
    "kolar": (13.1362, 78.1291),
    "bengaluru": (12.9716, 77.5946),
    "nashik": (19.9975, 73.7898),
    "lasalgaon": (20.1456, 74.2367),
    "pune": (18.5204, 73.8567),
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two coordinates in kilometers."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)
    a = (
        math.sin(d_phi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2) ** 2
    )
    return round(r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)), 2)


def estimate_road_distance_km(straight_line_km: float) -> float:
    """Apply a realistic 1.22x road-winding factor over straight-line distance."""
    return round(straight_line_km * 1.22, 2)


def resolve_coordinates(
    district: Optional[str] = None,
    location_text: Optional[str] = None,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
) -> Optional[Tuple[float, float]]:
    """Resolve coordinates from explicit lat/lng or reference Indian district lookup."""
    if latitude is not None and longitude is not None:
        return (latitude, longitude)

    candidates = []
    if district:
        candidates.append(district.strip().lower())
    if location_text:
        lower = location_text.strip().lower()
        candidates.append(lower)
        for token in [p.strip() for p in lower.split(",")]:
            if token:
                candidates.append(token)

    for cand in candidates:
        if cand in DISTRICT_COORDINATES:
            return DISTRICT_COORDINATES[cand]

    if location_text:
        lower = location_text.lower()
        for key, coords in DISTRICT_COORDINATES.items():
            if key in lower:
                return coords
    return None
