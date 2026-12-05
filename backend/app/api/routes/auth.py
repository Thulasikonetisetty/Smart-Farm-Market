import uuid
from typing import Any, Dict

from fastapi import APIRouter, Depends, HTTPException, status
import requests

from app.core.config import Settings, get_settings
from app.core.security import (
    create_jwt_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.database import LocalSQLiteStore, get_db, utc_now_iso
from app.models.schemas import (
    BuyerRegisterRequest,
    FarmerRegisterRequest,
    LoginRequest,
    ProfileUpdateRequest,
)
from app.services.geo import resolve_coordinates

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _issue_token(user: Dict[str, Any], settings: Settings) -> str:
    return create_jwt_token(
        {"sub": user["id"], "email": user["email"], "role": user["role"]},
        settings.jwt_secret_key,
        settings.jwt_expire_minutes,
    )


@router.post("/register/farmer", status_code=status.HTTP_201_CREATED)
def register_farmer(
    payload: FarmerRegisterRequest,
    db: LocalSQLiteStore = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if settings.data_backend_mode == "supabase" and settings.supabase_configured:
        auth_resp = requests.post(
            f"{settings.supabase_url}/auth/v1/signup",
            headers={"apikey": settings.supabase_anon_key, "Content-Type": "application/json"},
            json={"email": payload.email, "password": payload.password},
            timeout=10,
        )
        if auth_resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Supabase registration failed: {auth_resp.text}",
            )

    existing = db.get_user_by_email(payload.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user_id = str(uuid.uuid4())
    profile_id = str(uuid.uuid4())
    now = utc_now_iso()
    coords = resolve_coordinates(district=payload.district, location_text=payload.state)

    db.execute(
        """
        INSERT INTO users (id, email, mobile_number, password_hash, role, preferred_language, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'farmer', ?, 1, ?, ?)
        """,
        (
            user_id,
            payload.email,
            payload.mobile_number,
            hash_password(payload.password),
            payload.preferred_language,
            now,
            now,
        ),
    )
    db.execute(
        """
        INSERT INTO farmer_profiles (id, user_id, full_name, state, district, village, latitude, longitude, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            profile_id,
            user_id,
            payload.full_name.strip(),
            payload.state.strip(),
            payload.district.strip(),
            payload.village.strip(),
            coords[0] if coords else None,
            coords[1] if coords else None,
            now,
            now,
        ),
    )
    user = db.get_user_with_profile(user_id)
    token = _issue_token(user, settings)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/register/buyer", status_code=status.HTTP_201_CREATED)
def register_buyer(
    payload: BuyerRegisterRequest,
    db: LocalSQLiteStore = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if settings.data_backend_mode == "supabase" and settings.supabase_configured:
        auth_resp = requests.post(
            f"{settings.supabase_url}/auth/v1/signup",
            headers={"apikey": settings.supabase_anon_key, "Content-Type": "application/json"},
            json={"email": payload.email, "password": payload.password},
            timeout=10,
        )
        if auth_resp.status_code not in (200, 201):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Supabase registration failed: {auth_resp.text}",
            )

    existing = db.get_user_by_email(payload.email)
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user_id = str(uuid.uuid4())
    profile_id = str(uuid.uuid4())
    now = utc_now_iso()
    coords = resolve_coordinates(district=payload.district, location_text=payload.state)

    db.execute(
        """
        INSERT INTO users (id, email, mobile_number, password_hash, role, preferred_language, is_active, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'buyer', ?, 1, ?, ?)
        """,
        (
            user_id,
            payload.email,
            payload.mobile_number,
            hash_password(payload.password),
            payload.preferred_language,
            now,
            now,
        ),
    )
    db.execute(
        """
        INSERT INTO buyer_profiles (id, user_id, business_name, state, district, buyer_type, latitude, longitude, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            profile_id,
            user_id,
            payload.business_name.strip(),
            payload.state.strip(),
            payload.district.strip(),
            payload.buyer_type,
            coords[0] if coords else None,
            coords[1] if coords else None,
            now,
            now,
        ),
    )
    user = db.get_user_with_profile(user_id)
    token = _issue_token(user, settings)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.post("/login")
def login(
    payload: LoginRequest,
    db: LocalSQLiteStore = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    user_row = db.get_user_by_email(payload.email.strip().lower())
    if not user_row or not verify_password(payload.password, user_row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user_row.get("is_active", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact an administrator.",
        )
    if payload.expected_role and user_row["role"] != payload.expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This account is registered as '{user_row['role']}', not '{payload.expected_role}'.",
        )

    user = db.get_user_with_profile(user_row["id"])
    token = _issue_token(user, settings)
    return {"access_token": token, "token_type": "bearer", "user": user}


@router.get("/me")
def get_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    return {"user": current_user}


@router.patch("/me")
def update_me(
    payload: ProfileUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user),
    db: LocalSQLiteStore = Depends(get_db),
):
    now = utc_now_iso()
    user_id = current_user["id"]

    if payload.preferred_language:
        db.execute(
            "UPDATE users SET preferred_language = ?, updated_at = ? WHERE id = ?",
            (payload.preferred_language, now, user_id),
        )
    if payload.mobile_number:
        db.execute(
            "UPDATE users SET mobile_number = ?, updated_at = ? WHERE id = ?",
            (payload.mobile_number.strip(), now, user_id),
        )

    if current_user["role"] == "farmer":
        profile = current_user.get("profile") or {}
        db.execute(
            """
            UPDATE farmer_profiles
            SET full_name = ?, state = ?, district = ?, village = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (
                payload.full_name or profile.get("full_name", ""),
                payload.state or profile.get("state", ""),
                payload.district or profile.get("district", ""),
                payload.village or profile.get("village", ""),
                now,
                user_id,
            ),
        )
    elif current_user["role"] == "buyer":
        profile = current_user.get("profile") or {}
        db.execute(
            """
            UPDATE buyer_profiles
            SET business_name = ?, state = ?, district = ?, buyer_type = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (
                payload.business_name or profile.get("business_name", ""),
                payload.state or profile.get("state", ""),
                payload.district or profile.get("district", ""),
                payload.buyer_type or profile.get("buyer_type", "wholesaler"),
                now,
                user_id,
            ),
        )

    return {"user": db.get_user_with_profile(user_id)}
