from datetime import datetime
import math
from typing import Any, Dict, List, Optional

import requests

from app.core.config import Settings


OFFICIAL_SOURCE_NAME = "AGMARKNET (data.gov.in)"


def _parse_agmarknet_date(raw_date: Optional[str]) -> Optional[str]:
    """Normalize a date supplied by the feed; never substitute today's date."""
    if not isinstance(raw_date, str) or not raw_date.strip():
        return None
    for fmt in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw_date.strip(), fmt).date().isoformat()
        except ValueError:
            continue
    return None


def _unavailable(message: str, configured: bool, status_code: str) -> Dict[str, Any]:
    return {
        "status": "unavailable",
        "status_code": status_code,
        "configured": configured,
        "source_name": OFFICIAL_SOURCE_NAME,
        "message": message,
        "records": [],
        "record_count": 0,
    }


def fetch_official_agmarknet_prices(
    settings: Settings,
    commodity: Optional[str] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
    limit: int = 25,
) -> Dict[str, Any]:
    """Fetch and normalize official daily mandi price records from data.gov.in."""
    if not settings.agmarknet_configured:
        return _unavailable(
            "Official AGMARKNET access is not configured. Set DATA_GOV_IN_API_KEY in backend/.env.",
            configured=False,
            status_code="not_configured",
        )

    params: Dict[str, Any] = {
        "api-key": settings.data_gov_in_api_key,
        "format": "json",
        "limit": max(1, min(limit, 10000)),
    }
    if commodity:
        params["filters[commodity]"] = commodity
    if state:
        params["filters[state]"] = state
    if district:
        params["filters[district]"] = district

    url = f"{settings.data_gov_in_base_url}/{settings.data_gov_in_resource_id}"
    try:
        response = requests.get(url, params=params, timeout=10)
    except requests.RequestException as exc:
        # Do not include exception text: request URLs can contain the API key.
        return _unavailable(
            f"Could not reach the official data.gov.in feed ({type(exc).__name__}). "
            "Database prices remain available.",
            configured=True,
            status_code="connection_error",
        )

    if response.status_code != 200:
        return {
            "status": "error",
            "status_code": "http_error",
            "configured": True,
            "source_name": OFFICIAL_SOURCE_NAME,
            "http_status": response.status_code,
            "message": f"The official data.gov.in feed returned HTTP {response.status_code}. Database prices remain available.",
            "records": [],
            "record_count": 0,
        }

    try:
        payload = response.json()
    except (ValueError, requests.RequestException):
        payload = None
    if not isinstance(payload, dict) or not isinstance(payload.get("records"), list):
        return {
            "status": "error",
            "status_code": "invalid_response",
            "configured": True,
            "source_name": OFFICIAL_SOURCE_NAME,
            "message": "The official data.gov.in response was not valid JSON price data. Database prices remain available.",
            "records": [],
            "record_count": 0,
        }

    normalized: List[Dict[str, Any]] = []
    for item in payload["records"]:
        if not isinstance(item, dict):
            continue
        raw_commodity = item.get("commodity")
        if not isinstance(raw_commodity, str) or not raw_commodity.strip():
            continue
        try:
            min_price = float(item["min_price"])
            max_price = float(item["max_price"])
            modal_price = float(item["modal_price"])
        except (KeyError, TypeError, ValueError):
            continue
        if (
            not all(math.isfinite(value) and value > 0 for value in (min_price, max_price, modal_price))
            or min_price > modal_price
            or modal_price > max_price
        ):
            continue

        normalized.append(
            {
                "crop_name": raw_commodity.strip(),
                "variety": str(item.get("variety") or ""),
                "state": str(item.get("state") or ""),
                "district": str(item.get("district") or ""),
                "market_name": str(item.get("market") or ""),
                "min_price_per_quintal": min_price,
                "max_price_per_quintal": max_price,
                "modal_price_per_quintal": modal_price,
                "price_date": _parse_agmarknet_date(item.get("arrival_date")),
                "source_type": "official_api",
                "source_name": OFFICIAL_SOURCE_NAME,
                "verification_status": "verified",
            }
        )

    count = len(normalized)
    message = (
        f"Fetched {count} official record(s) from data.gov.in."
        if count
        else "The official feed returned no usable price records for these filters. Database prices remain available."
    )
    return {
        "status": "ok",
        "status_code": "records_available" if count else "no_records",
        "configured": True,
        "source_name": OFFICIAL_SOURCE_NAME,
        "message": message,
        "records": normalized,
        "record_count": count,
    }
