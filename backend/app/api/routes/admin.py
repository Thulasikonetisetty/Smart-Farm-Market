import json
from typing import Any, Dict, Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from app.core.config import Settings, get_settings
from app.core.security import require_roles
from app.db.database import LocalSQLiteStore, get_db, utc_now_iso
from app.models.schemas import (
    CropCreate,
    MarketCreate,
    MarketPriceCreate,
    PriceVerificationAction,
    ReportComplaintResolve,
)
from app.services.agmarknet import fetch_official_agmarknet_prices
from app.services.alerts import evaluate_price_alerts_for_verified_price
from app.services.csv_price_import import (
    MAX_CSV_BYTES,
    CSVImportError,
    import_market_prices_csv,
)

router = APIRouter(prefix="/admin", tags=["Admin Governance"])


@router.post("/import-market-prices")
def admin_import_market_prices_csv(
    file: UploadFile = File(...),
    price_unit: str = Form(...),
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    filename = file.filename or ""
    if not filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Upload a .csv market-price file.")

    content = file.file.read(MAX_CSV_BYTES + 1)
    if len(content) > MAX_CSV_BYTES:
        raise HTTPException(status_code=413, detail="CSV file exceeds the 20 MB import limit.")

    try:
        result = import_market_prices_csv(
            db=db,
            content=content,
            source_file=filename,
            price_unit=price_unit,
        )
    except CSVImportError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    result["message"] = (
        f"Imported CSV prices: {result['inserted']} inserted, {result['updated']} updated, "
        f"{result['unchanged']} unchanged; {result['unmapped_market_rows']} rows have no exact "
        "match to an existing geocoded market and will not be used for distance-based recommendations."
    )
    return result


@router.get("/overview")
def admin_overview(
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    farmers = db.fetch_one("SELECT COUNT(*) AS cnt FROM users WHERE role = 'farmer'")["cnt"]
    buyers = db.fetch_one("SELECT COUNT(*) AS cnt FROM users WHERE role = 'buyer'")["cnt"]
    listings = db.fetch_one("SELECT COUNT(*) AS cnt FROM crop_listings")["cnt"]
    requests_cnt = db.fetch_one("SELECT COUNT(*) AS cnt FROM purchase_requests")["cnt"]
    pending_prices = db.fetch_one(
        "SELECT COUNT(*) AS cnt FROM market_prices WHERE verification_status = 'pending'"
    )["cnt"]
    open_reports = db.fetch_one(
        "SELECT COUNT(*) AS cnt FROM reports_complaints WHERE status IN ('open', 'in_review')"
    )["cnt"]

    return {
        "metrics": {
            "total_farmers": farmers,
            "total_buyers": buyers,
            "total_crop_listings": listings,
            "total_purchase_requests": requests_cnt,
            "pending_price_verifications": pending_prices,
            "open_reports": open_reports,
        }
    }


@router.get("/users")
def admin_list_users(
    role: Optional[str] = Query(default=None),
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    where = "WHERE u.role = ?" if role else ""
    params = (role,) if role else ()
    users = db.fetch_all(
        f"""
        SELECT
          u.id, u.email, u.mobile_number, u.role, u.preferred_language, u.is_active, u.created_at,
          COALESCE(fp.full_name, bp.business_name, 'Administrator') AS display_name,
          COALESCE(fp.state, bp.state, '') AS state,
          COALESCE(fp.district, bp.district, '') AS district
        FROM users u
        LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
        LEFT JOIN buyer_profiles bp ON bp.user_id = u.id
        {where}
        ORDER BY u.created_at DESC
        """,
        params,
    )
    return {"users": users}


@router.patch("/users/{user_id}/status")
def admin_toggle_user_status(
    user_id: str,
    is_active: bool,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    target = db.fetch_one("SELECT id, role FROM users WHERE id = ?", (user_id,))
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target["id"] == current_user["id"]:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate themselves.")
    db.execute(
        "UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?",
        (1 if is_active else 0, utc_now_iso(), user_id),
    )
    return {"updated": True, "user_id": user_id, "is_active": is_active}


@router.post("/markets", status_code=status.HTTP_201_CREATED)
def admin_create_market(
    payload: MarketCreate,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    mid = str(uuid.uuid4())
    now = utc_now_iso()
    try:
        db.execute(
            """
            INSERT INTO markets (
              id, name, name_te, market_type, state, district, address,
              latitude, longitude, supported_crops, agmarknet_market_name,
              is_active, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                mid,
                payload.name.strip(),
                payload.name_te,
                payload.market_type,
                payload.state.strip(),
                payload.district.strip(),
                (payload.address or "").strip(),
                payload.latitude,
                payload.longitude,
                json.dumps(payload.supported_crops),
                payload.agmarknet_market_name or payload.name.strip(),
                now,
                now,
            ),
        )
    except Exception as exc:
        raise HTTPException(status_code=409, detail=f"Market could not be created: {exc}") from exc
    return {"market": db.fetch_one("SELECT * FROM markets WHERE id = ?", (mid,))}


@router.delete("/markets/{market_id}")
def admin_delete_market(
    market_id: str,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    existing = db.fetch_one("SELECT id FROM markets WHERE id = ?", (market_id,))
    if not existing:
        raise HTTPException(status_code=404, detail="Market not found.")
    db.execute("DELETE FROM markets WHERE id = ?", (market_id,))
    return {"deleted": True, "id": market_id}


@router.post("/crops", status_code=status.HTTP_201_CREATED)
def admin_create_crop(
    payload: CropCreate,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    cid = str(uuid.uuid4())
    now = utc_now_iso()
    try:
        db.execute(
            """
            INSERT INTO crops (id, name, name_te, category, default_unit, agmarknet_commodity, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (
                cid,
                payload.name.strip(),
                payload.name_te,
                payload.category.strip(),
                payload.default_unit.strip(),
                payload.agmarknet_commodity or payload.name.strip(),
                now,
                now,
            ),
        )
    except Exception as exc:
        raise HTTPException(status_code=409, detail=f"Crop already exists or invalid: {exc}") from exc
    return {"crop": db.fetch_one("SELECT * FROM crops WHERE id = ?", (cid,))}


@router.delete("/crops/{crop_id}")
def admin_delete_crop(
    crop_id: str,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    existing = db.fetch_one("SELECT id FROM crops WHERE id = ?", (crop_id,))
    if not existing:
        raise HTTPException(status_code=404, detail="Crop not found.")
    db.execute("DELETE FROM crops WHERE id = ?", (crop_id,))
    return {"deleted": True, "id": crop_id}


@router.get("/prices")
def admin_list_prices(
    verification_status: Optional[str] = Query(default=None),
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    where = "WHERE mp.verification_status = ?" if verification_status else ""
    params = (verification_status,) if verification_status else ()
    rows = db.fetch_all(
        f"""
        SELECT
          mp.*,
          m.name AS market_name,
          m.district,
          m.state,
          u_rec.email AS recorded_by_email,
          u_ver.email AS verified_by_email
        FROM market_prices mp
        JOIN markets m ON mp.market_id = m.id
        LEFT JOIN users u_rec ON mp.recorded_by = u_rec.id
        LEFT JOIN users u_ver ON mp.verified_by = u_ver.id
        {where}
        ORDER BY mp.created_at DESC
        """,
        params,
    )
    return {"prices": rows}


def _sync_verified_history(db: LocalSQLiteStore, price_row: Dict[str, Any]) -> None:
    """Upsert verified price into price_history for trend charts."""
    now = utc_now_iso()
    db.execute(
        """
        INSERT INTO price_history (
          id, market_id, crop_id, crop_name, min_price_per_quintal, max_price_per_quintal,
          modal_price_per_quintal, recorded_date, source_type, verification_status, source_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, ?)
        ON CONFLICT(market_id, crop_name, recorded_date, source_type)
        DO UPDATE SET
          min_price_per_quintal = excluded.min_price_per_quintal,
          max_price_per_quintal = excluded.max_price_per_quintal,
          modal_price_per_quintal = excluded.modal_price_per_quintal,
          source_name = excluded.source_name
        """,
        (
            str(uuid.uuid4()),
            price_row["market_id"],
            price_row.get("crop_id"),
            price_row["crop_name"],
            price_row["min_price_per_quintal"],
            price_row["max_price_per_quintal"],
            price_row["modal_price_per_quintal"],
            price_row["price_date"],
            price_row["source_type"],
            price_row["source_name"],
            now,
        ),
    )


@router.post("/prices", status_code=status.HTTP_201_CREATED)
def admin_create_verified_price(
    payload: MarketPriceCreate,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    market = db.fetch_one("SELECT * FROM markets WHERE id = ?", (payload.market_id,))
    if not market:
        raise HTTPException(status_code=404, detail="Market not found.")
    crop = db.fetch_one(
        "SELECT id FROM crops WHERE LOWER(name) = LOWER(?)", (payload.crop_name.strip(),)
    )

    now = utc_now_iso()
    pid = str(uuid.uuid4())
    source_type = payload.source_type if payload.source_type == "official_api" else "admin_verified"
    db.execute(
        """
        INSERT INTO market_prices (
          id, market_id, crop_id, crop_name, variety,
          min_price_per_quintal, max_price_per_quintal, modal_price_per_quintal,
          price_date, source_type, source_name, verification_status,
          recorded_by, verified_by, verified_at, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'verified', ?, ?, ?, ?, ?, ?)
        """,
        (
            pid,
            payload.market_id,
            crop["id"] if crop else None,
            payload.crop_name.strip(),
            payload.variety.strip(),
            payload.min_price_per_quintal,
            payload.max_price_per_quintal,
            payload.modal_price_per_quintal,
            payload.price_date.isoformat(),
            source_type,
            payload.source_name.strip(),
            current_user["id"],
            current_user["id"],
            now,
            payload.notes or "",
            now,
            now,
        ),
    )

    created = db.fetch_one("SELECT * FROM market_prices WHERE id = ?", (pid,))
    _sync_verified_history(db, created)
    triggered = evaluate_price_alerts_for_verified_price(
        db=db,
        market_id=created["market_id"],
        crop_name=created["crop_name"],
        modal_price_per_quintal=float(created["modal_price_per_quintal"]),
        source_type=created["source_type"],
        verification_status="verified",
        source_name=created["source_name"],
    )
    db.execute(
        """
        INSERT INTO price_audit_logs (id, market_price_id, actor_user_id, actor_email, action, previous_data, new_data, reason, created_at)
        VALUES (?, ?, ?, ?, 'created', NULL, ?, ?, ?)
        """,
        (
            str(uuid.uuid4()),
            pid,
            current_user["id"],
            current_user["email"],
            json.dumps(created),
            "Admin created verified price record",
            now,
        ),
    )
    return {"price": created, "alerts_triggered": len(triggered)}


@router.patch("/prices/{price_id}/verify")
def admin_verify_price(
    price_id: str,
    payload: PriceVerificationAction,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    existing = db.fetch_one("SELECT * FROM market_prices WHERE id = ?", (price_id,))
    if not existing:
        raise HTTPException(status_code=404, detail="Market price record not found.")

    now = utc_now_iso()
    new_source_type = (
        "admin_verified"
        if payload.verification_status == "verified"
        and existing["source_type"] == "manual_unverified"
        else existing["source_type"]
    )
    new_source_name = (
        "Admin Verified Mandi Record"
        if payload.verification_status == "verified"
        and existing["source_type"] == "manual_unverified"
        else existing["source_name"]
    )

    db.execute(
        """
        UPDATE market_prices
        SET verification_status = ?, source_type = ?, source_name = ?,
            verified_by = ?, verified_at = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            payload.verification_status,
            new_source_type,
            new_source_name,
            current_user["id"],
            now,
            now,
            price_id,
        ),
    )
    updated = db.fetch_one("SELECT * FROM market_prices WHERE id = ?", (price_id,))

    alerts_triggered = 0
    if payload.verification_status == "verified":
        _sync_verified_history(db, updated)
        triggered = evaluate_price_alerts_for_verified_price(
            db=db,
            market_id=updated["market_id"],
            crop_name=updated["crop_name"],
            modal_price_per_quintal=float(updated["modal_price_per_quintal"]),
            source_type=updated["source_type"],
            verification_status="verified",
            source_name=updated["source_name"],
        )
        alerts_triggered = len(triggered)

    db.execute(
        """
        INSERT INTO price_audit_logs (id, market_price_id, actor_user_id, actor_email, action, previous_data, new_data, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            str(uuid.uuid4()),
            price_id,
            current_user["id"],
            current_user["email"],
            payload.verification_status,
            json.dumps(existing),
            json.dumps(updated),
            payload.reason or f"Marked {payload.verification_status} by admin",
            now,
        ),
    )
    return {"price": updated, "alerts_triggered": alerts_triggered}


@router.get("/audit-logs")
def admin_price_audit_logs(
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    logs = db.fetch_all(
        "SELECT * FROM price_audit_logs ORDER BY created_at DESC LIMIT 100"
    )
    return {"audit_logs": logs}


@router.post("/sync-agmarknet")
def admin_sync_agmarknet(
    commodity: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    feed = fetch_official_agmarknet_prices(
        settings=settings, commodity=commodity, state=state, limit=50
    )
    if feed["status"] != "ok":
        return {
            "synced": 0,
            "fetched": feed.get("record_count", 0),
            "unmatched_market_count": 0,
            "missing_price_date_count": 0,
            **feed,
        }

    markets = db.fetch_all("SELECT * FROM markets WHERE is_active = 1")
    synced = 0
    unmatched_market_count = 0
    missing_price_date_count = 0
    now = utc_now_iso()
    for rec in feed["records"]:
        # SQLite requires a real source date; never substitute a generated date.
        if not rec.get("price_date"):
            missing_price_date_count += 1
            continue
        matched_market = next(
            (
                m
                for m in markets
                if (m.get("agmarknet_market_name") or "").lower()
                == rec["market_name"].lower()
                or rec["market_name"].lower() in m["name"].lower()
            ),
            None,
        )
        if not matched_market:
            unmatched_market_count += 1
            continue
        pid = str(uuid.uuid4())
        db.execute(
            """
            INSERT INTO market_prices (
              id, market_id, crop_name, variety, min_price_per_quintal,
              max_price_per_quintal, modal_price_per_quintal, price_date,
              source_type, source_name, verification_status, recorded_by,
              verified_by, verified_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'official_api', 'AGMARKNET (data.gov.in)', 'verified', ?, ?, ?, ?, ?)
            """,
            (
                pid,
                matched_market["id"],
                rec["crop_name"],
                rec["variety"],
                rec["min_price_per_quintal"],
                rec["max_price_per_quintal"],
                rec["modal_price_per_quintal"],
                rec["price_date"],
                current_user["id"],
                current_user["id"],
                now,
                now,
                now,
            ),
        )
        created = db.fetch_one("SELECT * FROM market_prices WHERE id = ?", (pid,))
        _sync_verified_history(db, created)
        evaluate_price_alerts_for_verified_price(
            db=db,
            market_id=matched_market["id"],
            crop_name=rec["crop_name"],
            modal_price_per_quintal=rec["modal_price_per_quintal"],
            source_type="official_api",
            verification_status="verified",
            source_name="AGMARKNET (data.gov.in)",
        )
        synced += 1

    fetched = len(feed["records"])
    skipped = unmatched_market_count + missing_price_date_count
    if not fetched:
        status_code = "no_records"
        message = "The official feed returned no usable price records for these filters. Database prices remain available."
    elif synced and skipped:
        status_code = "sync_partial"
        message = (
            f"Synced {synced} of {fetched} official AGMARKNET records. "
            f"Skipped {unmatched_market_count} without an active market match and "
            f"{missing_price_date_count} without a source price date."
        )
    elif synced:
        status_code = "sync_complete"
        message = f"Synced all {synced} official AGMARKNET records to registered markets."
    elif missing_price_date_count == fetched:
        status_code = "no_syncable_records"
        message = (
            f"Received {fetched} official AGMARKNET records, but none had a source price date. "
            "No prices were saved."
        )
    elif unmatched_market_count == fetched:
        status_code = "no_market_matches"
        message = (
            f"Received {fetched} official AGMARKNET records, but none matched an active registered market. "
            "No prices were saved."
        )
    else:
        status_code = "sync_skipped"
        message = (
            f"Received {fetched} official AGMARKNET records, but none could be saved. "
            f"{unmatched_market_count} had no active market match and "
            f"{missing_price_date_count} had no source price date."
        )

    return {
        "synced": synced,
        "fetched": fetched,
        "unmatched_market_count": unmatched_market_count,
        "missing_price_date_count": missing_price_date_count,
        "status": "ok",
        "status_code": status_code,
        "message": message,
    }


@router.get("/reports")
def admin_list_reports(
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    rows = db.fetch_all(
        """
        SELECT r.*, u.email AS reporter_email, u.role AS reporter_role
        FROM reports_complaints r
        LEFT JOIN users u ON r.reporter_user_id = u.id
        ORDER BY r.created_at DESC
        """
    )
    return {"reports": rows}


@router.patch("/reports/{report_id}")
def admin_resolve_report(
    report_id: str,
    payload: ReportComplaintResolve,
    current_user: Dict[str, Any] = Depends(require_roles("admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    existing = db.fetch_one("SELECT id FROM reports_complaints WHERE id = ?", (report_id,))
    if not existing:
        raise HTTPException(status_code=404, detail="Report not found.")
    db.execute(
        """
        UPDATE reports_complaints
        SET status = ?, admin_notes = ?, resolved_by = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            payload.status,
            (payload.admin_notes or "").strip(),
            current_user["id"],
            utc_now_iso(),
            report_id,
        ),
    )
    return {"report": db.fetch_one("SELECT * FROM reports_complaints WHERE id = ?", (report_id,))}
