from typing import Any, Dict, List

from app.db.database import LocalSQLiteStore, utc_now_iso


def evaluate_price_alerts_for_verified_price(
    db: LocalSQLiteStore,
    market_id: str,
    crop_name: str,
    modal_price_per_quintal: float,
    source_type: str,
    verification_status: str,
    source_name: str,
) -> List[Dict[str, Any]]:
    """
    Evaluate farmer price alerts ONLY when a price update is verified and
    sourced from official_api or admin_verified records.
    """
    if verification_status != "verified" or source_type not in (
        "official_api",
        "admin_verified",
    ):
        return []

    alerts = db.fetch_all(
        """
        SELECT * FROM price_alerts
        WHERE is_active = 1
          AND market_id = ?
          AND LOWER(crop_name) = LOWER(?)
        """,
        (market_id, crop_name),
    )

    triggered: List[Dict[str, Any]] = []
    now = utc_now_iso()
    for alert in alerts:
        target = float(alert["target_price_per_quintal"])
        cond = alert.get("condition", "gte")
        hit = (
            modal_price_per_quintal >= target
            if cond == "gte"
            else modal_price_per_quintal <= target
        )
        if hit:
            db.execute(
                """
                UPDATE price_alerts
                SET last_triggered_at = ?, last_triggered_price = ?, last_triggered_source = ?, updated_at = ?
                WHERE id = ?
                """,
                (now, modal_price_per_quintal, source_name, now, alert["id"]),
            )
            updated = db.fetch_one("SELECT * FROM price_alerts WHERE id = ?", (alert["id"],))
            if updated:
                triggered.append(updated)
    return triggered
