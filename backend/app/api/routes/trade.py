from typing import Any, Dict, Optional
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.security import get_current_user, require_roles
from app.db.database import LocalSQLiteStore, get_db, utc_now_iso
from app.models.schemas import (
    MessageCreate,
    PriceAlertCreate,
    PurchaseRequestCreate,
    PurchaseRequestDecision,
    ReportComplaintCreate,
)
from app.services.alerts import evaluate_price_alerts_for_verified_price

router = APIRouter(tags=["Marketplace Trade, Messaging & Alerts"])


# --- Purchase Requests ---

@router.post("/purchase-requests", status_code=status.HTTP_201_CREATED)
def create_purchase_request(
    payload: PurchaseRequestCreate,
    current_user: Dict[str, Any] = Depends(require_roles("buyer")),
    db: LocalSQLiteStore = Depends(get_db),
):
    listing = db.fetch_one("SELECT * FROM crop_listings WHERE id = ?", (payload.listing_id,))
    if not listing:
        raise HTTPException(status_code=404, detail="Crop listing not found.")
    if listing["status"] != "active":
        raise HTTPException(
            status_code=400, detail="This crop listing is no longer active for purchase requests."
        )
    if payload.required_quantity_kg > float(listing["available_quantity_kg"]):
        raise HTTPException(
            status_code=400,
            detail=f"Requested quantity ({payload.required_quantity_kg} kg) exceeds available quantity ({listing['available_quantity_kg']} kg).",
        )

    req_id = str(uuid.uuid4())
    now = utc_now_iso()
    db.execute(
        """
        INSERT INTO purchase_requests (
          id, listing_id, buyer_id, farmer_id, required_quantity_kg,
          offered_price_per_quintal, buyer_note, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
        """,
        (
            req_id,
            listing["id"],
            current_user["id"],
            listing["farmer_id"],
            payload.required_quantity_kg,
            payload.offered_price_per_quintal,
            (payload.buyer_note or "").strip(),
            now,
            now,
        ),
    )
    created = db.fetch_one("SELECT * FROM purchase_requests WHERE id = ?", (req_id,))
    return {"purchase_request": created}


@router.get("/purchase-requests")
def list_purchase_requests(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    role = current_user["role"]
    where = "1=1"
    params: tuple = ()
    if role == "farmer":
        where = "pr.farmer_id = ?"
        params = (current_user["id"],)
    elif role == "buyer":
        where = "pr.buyer_id = ?"
        params = (current_user["id"],)

    rows = db.fetch_all(
        f"""
        SELECT
          pr.*,
          cl.crop_name,
          cl.crop_variety,
          cl.available_quantity_kg,
          cl.expected_price_per_quintal,
          cl.pickup_location,
          cl.image_urls,
          fp.full_name AS farmer_name,
          bp.business_name AS buyer_name,
          bp.buyer_type AS buyer_type,
          bp.district AS buyer_district,
          bp.state AS buyer_state
        FROM purchase_requests pr
        JOIN crop_listings cl ON pr.listing_id = cl.id
        LEFT JOIN farmer_profiles fp ON fp.user_id = pr.farmer_id
        LEFT JOIN buyer_profiles bp ON bp.user_id = pr.buyer_id
        WHERE {where}
        ORDER BY pr.created_at DESC
        """,
        params,
    )
    return {"purchase_requests": rows, "count": len(rows)}


@router.patch("/purchase-requests/{request_id}")
def respond_to_purchase_request(
    request_id: str,
    payload: PurchaseRequestDecision,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    req = db.fetch_one("SELECT * FROM purchase_requests WHERE id = ?", (request_id,))
    if not req:
        raise HTTPException(status_code=404, detail="Purchase request not found.")

    role = current_user["role"]
    uid = current_user["id"]
    if role == "farmer" and req["farmer_id"] != uid:
        raise HTTPException(status_code=403, detail="Only the listing's farmer can respond.")
    if role == "buyer":
        if req["buyer_id"] != uid or payload.status != "cancelled":
            raise HTTPException(
                status_code=403, detail="Buyers can only cancel their own pending requests."
            )
    elif role not in ("farmer", "admin"):
        raise HTTPException(status_code=403, detail="Not authorized.")

    now = utc_now_iso()
    db.execute(
        """
        UPDATE purchase_requests
        SET status = ?, farmer_response_note = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            payload.status,
            (payload.farmer_response_note or "").strip(),
            now,
            request_id,
        ),
    )
    updated = db.fetch_one("SELECT * FROM purchase_requests WHERE id = ?", (request_id,))
    return {"purchase_request": updated}


# --- Direct Messaging ---

@router.get("/messages")
def list_messages(
    peer_id: Optional[str] = Query(default=None),
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    uid = current_user["id"]
    if peer_id:
        rows = db.fetch_all(
            """
            SELECT m.*, u_s.role AS sender_role
            FROM messages m
            JOIN users u_s ON m.sender_id = u_s.id
            WHERE (m.sender_id = ? AND m.recipient_id = ?)
               OR (m.sender_id = ? AND m.recipient_id = ?)
            ORDER BY m.created_at ASC
            """,
            (uid, peer_id, peer_id, uid),
        )
        return {"messages": rows}

    # Conversation summaries
    all_msgs = db.fetch_all(
        """
        SELECT
          m.*,
          COALESCE(fp_s.full_name, bp_s.business_name, u_s.email) AS sender_name,
          COALESCE(fp_r.full_name, bp_r.business_name, u_r.email) AS recipient_name
        FROM messages m
        JOIN users u_s ON m.sender_id = u_s.id
        JOIN users u_r ON m.recipient_id = u_r.id
        LEFT JOIN farmer_profiles fp_s ON fp_s.user_id = u_s.id
        LEFT JOIN buyer_profiles bp_s ON bp_s.user_id = u_s.id
        LEFT JOIN farmer_profiles fp_r ON fp_r.user_id = u_r.id
        LEFT JOIN buyer_profiles bp_r ON bp_r.user_id = u_r.id
        WHERE m.sender_id = ? OR m.recipient_id = ?
        ORDER BY m.created_at DESC
        """,
        (uid, uid),
    )
    threads: Dict[str, Dict[str, Any]] = {}
    for msg in all_msgs:
        other_id = msg["recipient_id"] if msg["sender_id"] == uid else msg["sender_id"]
        other_name = msg["recipient_name"] if msg["sender_id"] == uid else msg["sender_name"]
        if other_id not in threads:
            threads[other_id] = {
                "peer_id": other_id,
                "peer_name": other_name,
                "last_message": msg["body"],
                "last_message_at": msg["created_at"],
                "unread_count": 0,
            }
        if msg["recipient_id"] == uid and not msg["is_read"]:
            threads[other_id]["unread_count"] += 1

    return {"messages": all_msgs, "threads": list(threads.values())}


@router.post("/messages", status_code=status.HTTP_201_CREATED)
def send_message(
    payload: MessageCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    if payload.recipient_id == current_user["id"]:
        raise HTTPException(status_code=400, detail="Cannot send a message to yourself.")
    recipient = db.fetch_one("SELECT id FROM users WHERE id = ?", (payload.recipient_id,))
    if not recipient:
        raise HTTPException(status_code=404, detail="Recipient user not found.")

    msg_id = str(uuid.uuid4())
    db.execute(
        """
        INSERT INTO messages (id, sender_id, recipient_id, listing_id, purchase_request_id, body, is_read, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (
            msg_id,
            current_user["id"],
            payload.recipient_id,
            payload.listing_id,
            payload.purchase_request_id,
            payload.body.strip(),
            utc_now_iso(),
        ),
    )
    created = db.fetch_one("SELECT * FROM messages WHERE id = ?", (msg_id,))
    return {"message": created}


@router.post("/messages/mark-read/{peer_id}")
def mark_messages_read(
    peer_id: str,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    db.execute(
        "UPDATE messages SET is_read = 1 WHERE sender_id = ? AND recipient_id = ?",
        (peer_id, current_user["id"]),
    )
    return {"marked_read": True}


# --- Price Alerts ---

@router.get("/alerts")
def list_my_price_alerts(
    current_user: Dict[str, Any] = Depends(require_roles("farmer")),
    db: LocalSQLiteStore = Depends(get_db),
):
    rows = db.fetch_all(
        """
        SELECT pa.*, m.name AS market_name, m.district, m.state
        FROM price_alerts pa
        JOIN markets m ON pa.market_id = m.id
        WHERE pa.farmer_id = ?
        ORDER BY pa.created_at DESC
        """,
        (current_user["id"],),
    )
    return {"alerts": rows}


@router.post("/alerts", status_code=status.HTTP_201_CREATED)
def create_price_alert(
    payload: PriceAlertCreate,
    current_user: Dict[str, Any] = Depends(require_roles("farmer")),
    db: LocalSQLiteStore = Depends(get_db),
):
    market = db.fetch_one("SELECT * FROM markets WHERE id = ?", (payload.market_id,))
    if not market:
        raise HTTPException(status_code=404, detail="Selected market not found.")
    crop = db.fetch_one(
        "SELECT id FROM crops WHERE LOWER(name) = LOWER(?)", (payload.crop_name.strip(),)
    )

    alert_id = str(uuid.uuid4())
    now = utc_now_iso()
    db.execute(
        """
        INSERT INTO price_alerts (
          id, farmer_id, crop_id, crop_name, market_id, target_price_per_quintal,
          condition, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        """,
        (
            alert_id,
            current_user["id"],
            crop["id"] if crop else None,
            payload.crop_name.strip(),
            payload.market_id,
            payload.target_price_per_quintal,
            payload.condition,
            now,
            now,
        ),
    )

    # Check if an existing VERIFIED official/admin price already satisfies this alert
    latest_verified = db.fetch_one(
        """
        SELECT * FROM market_prices
        WHERE market_id = ?
          AND LOWER(crop_name) = LOWER(?)
          AND verification_status = 'verified'
          AND source_type IN ('official_api', 'admin_verified')
        ORDER BY price_date DESC, updated_at DESC
        LIMIT 1
        """,
        (payload.market_id, payload.crop_name.strip()),
    )
    if latest_verified:
        evaluate_price_alerts_for_verified_price(
            db=db,
            market_id=payload.market_id,
            crop_name=payload.crop_name.strip(),
            modal_price_per_quintal=float(latest_verified["modal_price_per_quintal"]),
            source_type=latest_verified["source_type"],
            verification_status=latest_verified["verification_status"],
            source_name=latest_verified["source_name"],
        )

    created = db.fetch_one(
        """
        SELECT pa.*, m.name AS market_name, m.district, m.state
        FROM price_alerts pa
        JOIN markets m ON pa.market_id = m.id
        WHERE pa.id = ?
        """,
        (alert_id,),
    )
    return {"alert": created}


@router.delete("/alerts/{alert_id}")
def delete_price_alert(
    alert_id: str,
    current_user: Dict[str, Any] = Depends(require_roles("farmer")),
    db: LocalSQLiteStore = Depends(get_db),
):
    existing = db.fetch_one("SELECT * FROM price_alerts WHERE id = ?", (alert_id,))
    if not existing:
        raise HTTPException(status_code=404, detail="Price alert not found.")
    if existing["farmer_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Cannot delete another farmer's alert.")
    db.execute("DELETE FROM price_alerts WHERE id = ?", (alert_id,))
    return {"deleted": True, "id": alert_id}


# --- Reports & Complaints ---

@router.post("/reports", status_code=status.HTTP_201_CREATED)
def submit_report_complaint(
    payload: ReportComplaintCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    rep_id = str(uuid.uuid4())
    now = utc_now_iso()
    db.execute(
        """
        INSERT INTO reports_complaints (
          id, reporter_user_id, category, subject, description, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)
        """,
        (
            rep_id,
            current_user["id"],
            payload.category,
            payload.subject.strip(),
            payload.description.strip(),
            now,
            now,
        ),
    )
    created = db.fetch_one("SELECT * FROM reports_complaints WHERE id = ?", (rep_id,))
    return {"report": created}


@router.get("/reports/my")
def my_reports(
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    rows = db.fetch_all(
        "SELECT * FROM reports_complaints WHERE reporter_user_id = ? ORDER BY created_at DESC",
        (current_user["id"],),
    )
    return {"reports": rows}
