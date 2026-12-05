from pathlib import Path
from typing import Any, Dict, Optional
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status

from app.core.config import Settings, get_settings
from app.core.security import get_optional_user, require_roles
from app.db.database import LocalSQLiteStore, get_db, get_supabase_gateway, utc_now_iso
from app.models.schemas import CropListingCreate, CropListingUpdate

router = APIRouter(prefix="/listings", tags=["Crop Listings"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def _is_valid_image_bytes(content: bytes, content_type: str) -> bool:
    if content_type == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    if content_type == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/webp":
        return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    return False


@router.post("/upload-image")
async def upload_crop_image(
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(require_roles("farmer", "admin")),
    settings: Settings = Depends(get_settings),
):
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported image format. Please upload JPEG, PNG, or WebP images.",
        )

    content = await file.read(MAX_IMAGE_BYTES + 1)
    if len(content) == 0 or len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be non-empty and under 5 MB.",
        )
    if not _is_valid_image_bytes(content, file.content_type):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file contents do not match the declared image format.",
        )

    ext = ALLOWED_IMAGE_TYPES[file.content_type]
    filename = f"{uuid.uuid4()}{ext}"
    rel_path = f"{current_user['id']}/{filename}"

    supa = get_supabase_gateway()
    if supa is not None:
        public_url = supa.upload_image(rel_path, content, file.content_type)
        return {"url": public_url, "storage": "supabase"}

    upload_root = Path(settings.local_upload_dir) / current_user["id"]
    upload_root.mkdir(parents=True, exist_ok=True)
    target_path = upload_root / filename
    target_path.write_bytes(content)
    return {"url": f"/uploads/{rel_path}", "storage": "local"}


@router.get("")
def list_crop_listings(
    crop_name: Optional[str] = Query(default=None),
    state: Optional[str] = Query(default=None),
    district: Optional[str] = Query(default=None),
    min_price: Optional[float] = Query(default=None, ge=0),
    max_price: Optional[float] = Query(default=None, ge=0),
    min_quantity_kg: Optional[float] = Query(default=None, ge=0),
    max_quantity_kg: Optional[float] = Query(default=None, ge=0),
    search: Optional[str] = Query(default=None),
    listing_status: str = Query(default="active"),
    db: LocalSQLiteStore = Depends(get_db),
    current_user: Optional[Dict[str, Any]] = Depends(get_optional_user),
):
    conditions = ["cl.status = ?"]
    params: list[Any] = [listing_status]

    if crop_name:
        conditions.append("LOWER(cl.crop_name) LIKE ?")
        params.append(f"%{crop_name.strip().lower()}%")
    if state:
        conditions.append("LOWER(cl.pickup_state) LIKE ?")
        params.append(f"%{state.strip().lower()}%")
    if district:
        conditions.append("LOWER(cl.pickup_district) LIKE ?")
        params.append(f"%{district.strip().lower()}%")
    if min_price is not None:
        conditions.append("cl.expected_price_per_quintal >= ?")
        params.append(min_price)
    if max_price is not None:
        conditions.append("cl.expected_price_per_quintal <= ?")
        params.append(max_price)
    if min_quantity_kg is not None:
        conditions.append("cl.available_quantity_kg >= ?")
        params.append(min_quantity_kg)
    if max_quantity_kg is not None:
        conditions.append("cl.available_quantity_kg <= ?")
        params.append(max_quantity_kg)
    if search:
        q = f"%{search.strip().lower()}%"
        conditions.append(
            "(LOWER(cl.crop_name) LIKE ? OR LOWER(cl.crop_variety) LIKE ? OR LOWER(cl.pickup_location) LIKE ?)"
        )
        params.extend([q, q, q])

    where_sql = " AND ".join(conditions)
    rows = db.fetch_all(
        f"""
        SELECT
          cl.*,
          fp.full_name AS farmer_name,
          fp.village AS farmer_village,
          fp.district AS farmer_district,
          fp.state AS farmer_state,
          u.mobile_number AS farmer_mobile
        FROM crop_listings cl
        JOIN users u ON cl.farmer_id = u.id
        LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
        WHERE {where_sql}
        ORDER BY cl.created_at DESC
        """,
        tuple(params),
    )

    # Mask direct mobile phone from unauthenticated public visitors
    if current_user is None:
        for row in rows:
            row["farmer_mobile"] = None

    return {"listings": rows, "count": len(rows)}


@router.get("/my")
def my_crop_listings(
    current_user: Dict[str, Any] = Depends(require_roles("farmer")),
    db: LocalSQLiteStore = Depends(get_db),
):
    rows = db.fetch_all(
        """
        SELECT * FROM crop_listings
        WHERE farmer_id = ?
        ORDER BY created_at DESC
        """,
        (current_user["id"],),
    )
    return {"listings": rows, "count": len(rows)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_crop_listing(
    payload: CropListingCreate,
    current_user: Dict[str, Any] = Depends(require_roles("farmer")),
    db: LocalSQLiteStore = Depends(get_db),
):
    import json

    profile = current_user.get("profile") or {}
    crop = db.fetch_one(
        "SELECT id FROM crops WHERE LOWER(name) = LOWER(?)", (payload.crop_name.strip(),)
    )
    listing_id = str(uuid.uuid4())
    now = utc_now_iso()

    db.execute(
        """
        INSERT INTO crop_listings (
          id, farmer_id, crop_id, crop_name, crop_variety, available_quantity_kg,
          expected_price_per_quintal, harvest_date, description, image_urls,
          pickup_state, pickup_district, pickup_village, pickup_location, status,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
        """,
        (
            listing_id,
            current_user["id"],
            crop["id"] if crop else None,
            payload.crop_name.strip(),
            payload.crop_variety.strip(),
            payload.available_quantity_kg,
            payload.expected_price_per_quintal,
            payload.harvest_date.isoformat(),
            (payload.description or "").strip(),
            json.dumps(payload.image_urls),
            (payload.pickup_state or profile.get("state") or "").strip(),
            (payload.pickup_district or profile.get("district") or "").strip(),
            (payload.pickup_village or profile.get("village") or "").strip(),
            payload.pickup_location.strip(),
            now,
            now,
        ),
    )
    created = db.fetch_one("SELECT * FROM crop_listings WHERE id = ?", (listing_id,))
    return {"listing": created}


@router.patch("/{listing_id}")
def update_crop_listing(
    listing_id: str,
    payload: CropListingUpdate,
    current_user: Dict[str, Any] = Depends(require_roles("farmer", "admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    import json

    existing = db.fetch_one("SELECT * FROM crop_listings WHERE id = ?", (listing_id,))
    if not existing:
        raise HTTPException(status_code=404, detail="Crop listing not found.")
    if current_user["role"] != "admin" and existing["farmer_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="You can only edit your own listings.")

    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        return {"listing": existing}

    if "harvest_date" in updates and updates["harvest_date"] is not None:
        updates["harvest_date"] = updates["harvest_date"].isoformat()
    if "image_urls" in updates and updates["image_urls"] is not None:
        updates["image_urls"] = json.dumps(updates["image_urls"])

    updates["updated_at"] = utc_now_iso()
    set_clause = ", ".join(f"{col} = ?" for col in updates.keys())
    values = list(updates.values()) + [listing_id]
    db.execute(f"UPDATE crop_listings SET {set_clause} WHERE id = ?", tuple(values))
    updated = db.fetch_one("SELECT * FROM crop_listings WHERE id = ?", (listing_id,))
    return {"listing": updated}


@router.delete("/{listing_id}")
def delete_crop_listing(
    listing_id: str,
    current_user: Dict[str, Any] = Depends(require_roles("farmer", "admin")),
    db: LocalSQLiteStore = Depends(get_db),
):
    existing = db.fetch_one("SELECT * FROM crop_listings WHERE id = ?", (listing_id,))
    if not existing:
        raise HTTPException(status_code=404, detail="Crop listing not found.")
    if current_user["role"] != "admin" and existing["farmer_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="You can only delete your own listings.")

    db.execute("DELETE FROM crop_listings WHERE id = ?", (listing_id,))
    return {"deleted": True, "id": listing_id}
