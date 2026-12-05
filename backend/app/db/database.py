import json
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

from app.core.config import Settings, get_settings

SEED_CROPS = [
    ("Tomato", "టమాటా", "Vegetables", "quintal", "Tomato"),
    ("Onion", "ఉల్లిపాయ", "Vegetables", "quintal", "Onion"),
    ("Paddy (Dhan - Common)", "వరి (ధాన్యం)", "Cereals", "quintal", "Paddy(Dhan)(Common)"),
    ("Cotton", "పత్తి", "Cash Crops", "quintal", "Cotton"),
    ("Chilli Red", "ఎండు మిర్చి", "Spices", "quintal", "Chillies (Red)"),
    ("Turmeric", "పసుపు", "Spices", "quintal", "Turmeric"),
    ("Maize", "మొక్కజొన్న", "Cereals", "quintal", "Maize"),
    ("Groundnut", "వేరుశెనగ", "Oilseeds", "quintal", "Groundnut"),
    ("Bengal Gram (Chana)", "శనగలు", "Pulses", "quintal", "Bengal Gram(Gram)(Whole)"),
    ("Banana", "అరటి", "Fruits", "quintal", "Banana"),
]

SEED_MARKETS = [
    (
        "Guntur APMC Market Yard",
        "గుంటూరు వ్యవసాయ మార్కెట్ యార్డ్",
        "APMC",
        "Andhra Pradesh",
        "Guntur",
        "Mirchi Yard Road, Guntur, Andhra Pradesh",
        16.2991,
        80.4365,
        ["Chilli Red", "Cotton", "Paddy (Dhan - Common)", "Turmeric"],
        "Guntur",
    ),
    (
        "Vijayawada Rythu Bazar (Swaraj Maidan)",
        "విజయవాడ రైతు బజార్",
        "Rythu Bazar",
        "Andhra Pradesh",
        "NTR (Krishna)",
        "MG Road, Vijayawada, Andhra Pradesh",
        16.5062,
        80.6480,
        ["Tomato", "Onion", "Banana", "Paddy (Dhan - Common)"],
        "Vijayawada",
    ),
    (
        "Kurnool Agricultural Market Committee",
        "కర్నూలు వ్యవసాయ మార్కెట్ కమిటీ",
        "APMC",
        "Andhra Pradesh",
        "Kurnool",
        "Bellary Chowrasta, Kurnool, Andhra Pradesh",
        15.8281,
        78.0373,
        ["Onion", "Groundnut", "Cotton", "Maize"],
        "Kurnool",
    ),
    (
        "Madanapalle Tomato Market",
        "మదనపల్లె టమాటా మార్కెట్",
        "APMC",
        "Andhra Pradesh",
        "Annamayya",
        "Punganur Road, Madanapalle, Andhra Pradesh",
        13.5503,
        78.5029,
        ["Tomato", "Groundnut"],
        "Madanapalle",
    ),
    (
        "Warangal Enumamula Market Yard",
        "వరంగల్ ఎనుమాముల మార్కెట్ యార్డ్",
        "APMC",
        "Telangana",
        "Warangal",
        "Enumamula, Warangal, Telangana",
        17.9926,
        79.6224,
        ["Cotton", "Chilli Red", "Turmeric", "Maize", "Paddy (Dhan - Common)"],
        "Warangal",
    ),
    (
        "Nizamabad Agricultural Market Yard",
        "నిజామాబాద్ వ్యవసాయ మార్కెట్ యార్డ్",
        "APMC",
        "Telangana",
        "Nizamabad",
        "Shraddhanand Gunj, Nizamabad, Telangana",
        18.6725,
        78.0941,
        ["Turmeric", "Maize", "Paddy (Dhan - Common)", "Bengal Gram (Chana)"],
        "Nizamabad",
    ),
    (
        "Bowenpally Agricultural Market (Hyderabad)",
        "బోయిన్‌పల్లి వ్యవసాయ మార్కెట్",
        "Wholesale Mandi",
        "Telangana",
        "Hyderabad",
        "Bowenpally, Secunderabad, Telangana",
        17.4682,
        78.4812,
        ["Tomato", "Onion", "Banana", "Chilli Red"],
        "Bowenpally",
    ),
    (
        "Khammam Agricultural Market",
        "ఖమ్మం వ్యవసాయ మార్కెట్",
        "APMC",
        "Telangana",
        "Khammam",
        "Wyra Road, Khammam, Telangana",
        17.2473,
        80.1514,
        ["Chilli Red", "Cotton", "Paddy (Dhan - Common)"],
        "Khammam",
    ),
    (
        "Kolar APMC Market",
        "కోలార్ ఏపీఎంసీ మార్కెట్",
        "APMC",
        "Karnataka",
        "Kolar",
        "NH-75, Kolar, Karnataka",
        13.1362,
        78.1291,
        ["Tomato", "Onion"],
        "Kolar",
    ),
    (
        "Lasalgaon APMC Onion Market",
        "లాసల్‌గావ్ ఉల్లిపాయ మార్కెట్",
        "APMC",
        "Maharashtra",
        "Nashik",
        "Lasalgaon, Niphad, Nashik, Maharashtra",
        20.1456,
        74.2367,
        ["Onion", "Maize"],
        "Lasalgaon",
    ),
]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class LocalSQLiteStore:
    """Thread-safe SQLite database matching the Supabase PostgreSQL schema."""

    def __init__(self, db_path: str):
        self.db_path = db_path
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()
        self._seed_reference_data()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                  id TEXT PRIMARY KEY,
                  email TEXT NOT NULL UNIQUE,
                  mobile_number TEXT NOT NULL,
                  password_hash TEXT NOT NULL,
                  role TEXT NOT NULL CHECK (role IN ('farmer', 'buyer', 'admin')),
                  preferred_language TEXT NOT NULL DEFAULT 'en',
                  is_active INTEGER NOT NULL DEFAULT 1,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS farmer_profiles (
                  id TEXT PRIMARY KEY,
                  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
                  full_name TEXT NOT NULL,
                  state TEXT NOT NULL,
                  district TEXT NOT NULL,
                  village TEXT NOT NULL,
                  latitude REAL,
                  longitude REAL,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS buyer_profiles (
                  id TEXT PRIMARY KEY,
                  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
                  business_name TEXT NOT NULL,
                  state TEXT NOT NULL,
                  district TEXT NOT NULL,
                  buyer_type TEXT NOT NULL,
                  latitude REAL,
                  longitude REAL,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS crops (
                  id TEXT PRIMARY KEY,
                  name TEXT NOT NULL UNIQUE,
                  name_te TEXT,
                  category TEXT NOT NULL,
                  default_unit TEXT NOT NULL DEFAULT 'quintal',
                  agmarknet_commodity TEXT,
                  is_active INTEGER NOT NULL DEFAULT 1,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS markets (
                  id TEXT PRIMARY KEY,
                  name TEXT NOT NULL,
                  name_te TEXT,
                  market_type TEXT NOT NULL DEFAULT 'APMC',
                  state TEXT NOT NULL,
                  district TEXT NOT NULL,
                  address TEXT,
                  latitude REAL NOT NULL,
                  longitude REAL NOT NULL,
                  supported_crops TEXT NOT NULL DEFAULT '[]',
                  agmarknet_market_name TEXT,
                  is_active INTEGER NOT NULL DEFAULT 1,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL,
                  UNIQUE (name, district, state)
                );

                CREATE TABLE IF NOT EXISTS crop_listings (
                  id TEXT PRIMARY KEY,
                  farmer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
                  crop_name TEXT NOT NULL,
                  crop_variety TEXT NOT NULL,
                  available_quantity_kg REAL NOT NULL,
                  expected_price_per_quintal REAL NOT NULL,
                  harvest_date TEXT NOT NULL,
                  description TEXT,
                  image_urls TEXT NOT NULL DEFAULT '[]',
                  pickup_state TEXT NOT NULL,
                  pickup_district TEXT NOT NULL,
                  pickup_village TEXT NOT NULL,
                  pickup_location TEXT NOT NULL,
                  status TEXT NOT NULL DEFAULT 'active',
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS market_prices (
                  id TEXT PRIMARY KEY,
                  market_id TEXT NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
                  crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
                  crop_name TEXT NOT NULL,
                  variety TEXT DEFAULT 'FAQ',
                  min_price_per_quintal REAL NOT NULL,
                  max_price_per_quintal REAL NOT NULL,
                  modal_price_per_quintal REAL NOT NULL,
                  price_date TEXT NOT NULL,
                  source_type TEXT NOT NULL,
                  source_name TEXT NOT NULL,
                  verification_status TEXT NOT NULL DEFAULT 'pending',
                  recorded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
                  verified_by TEXT REFERENCES users(id) ON DELETE SET NULL,
                  verified_at TEXT,
                  notes TEXT,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS imported_market_prices (
                  id TEXT PRIMARY KEY,
                  identity_key TEXT NOT NULL UNIQUE,
                  market_id TEXT REFERENCES markets(id) ON DELETE SET NULL,
                  state TEXT NOT NULL,
                  district TEXT NOT NULL,
                  market_name TEXT NOT NULL,
                  crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
                  crop_name TEXT NOT NULL,
                  variety TEXT NOT NULL DEFAULT '',
                  grade TEXT NOT NULL DEFAULT '',
                  min_price_per_quintal REAL NOT NULL,
                  max_price_per_quintal REAL NOT NULL,
                  modal_price_per_quintal REAL NOT NULL,
                  price_date TEXT NOT NULL,
                  price_unit TEXT NOT NULL CHECK (price_unit = 'INR/quintal'),
                  source_type TEXT NOT NULL DEFAULT 'imported_csv',
                  source_name TEXT NOT NULL,
                  source_file TEXT NOT NULL,
                  verification_status TEXT NOT NULL DEFAULT 'unverified',
                  imported_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_imported_market_prices_crop_date
                  ON imported_market_prices(crop_name, price_date DESC);
                CREATE INDEX IF NOT EXISTS idx_imported_market_prices_location
                  ON imported_market_prices(state, district, market_name);

                CREATE TABLE IF NOT EXISTS price_history (
                  id TEXT PRIMARY KEY,
                  market_id TEXT NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
                  crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
                  crop_name TEXT NOT NULL,
                  min_price_per_quintal REAL NOT NULL,
                  max_price_per_quintal REAL NOT NULL,
                  modal_price_per_quintal REAL NOT NULL,
                  recorded_date TEXT NOT NULL,
                  source_type TEXT NOT NULL,
                  verification_status TEXT NOT NULL DEFAULT 'verified',
                  source_name TEXT NOT NULL,
                  created_at TEXT NOT NULL,
                  UNIQUE (market_id, crop_name, recorded_date, source_type)
                );

                CREATE TABLE IF NOT EXISTS price_audit_logs (
                  id TEXT PRIMARY KEY,
                  market_price_id TEXT REFERENCES market_prices(id) ON DELETE SET NULL,
                  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                  actor_email TEXT,
                  action TEXT NOT NULL,
                  previous_data TEXT,
                  new_data TEXT,
                  reason TEXT,
                  created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS purchase_requests (
                  id TEXT PRIMARY KEY,
                  listing_id TEXT NOT NULL REFERENCES crop_listings(id) ON DELETE CASCADE,
                  buyer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  farmer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  required_quantity_kg REAL NOT NULL,
                  offered_price_per_quintal REAL NOT NULL,
                  buyer_note TEXT,
                  farmer_response_note TEXT,
                  status TEXT NOT NULL DEFAULT 'pending',
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS messages (
                  id TEXT PRIMARY KEY,
                  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  recipient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  listing_id TEXT REFERENCES crop_listings(id) ON DELETE SET NULL,
                  purchase_request_id TEXT REFERENCES purchase_requests(id) ON DELETE SET NULL,
                  body TEXT NOT NULL,
                  is_read INTEGER NOT NULL DEFAULT 0,
                  created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS price_alerts (
                  id TEXT PRIMARY KEY,
                  farmer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                  crop_id TEXT REFERENCES crops(id) ON DELETE SET NULL,
                  crop_name TEXT NOT NULL,
                  market_id TEXT NOT NULL REFERENCES markets(id) ON DELETE CASCADE,
                  target_price_per_quintal REAL NOT NULL,
                  condition TEXT NOT NULL DEFAULT 'gte',
                  is_active INTEGER NOT NULL DEFAULT 1,
                  last_triggered_at TEXT,
                  last_triggered_price REAL,
                  last_triggered_source TEXT,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS transportation_estimates (
                  id TEXT PRIMARY KEY,
                  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                  origin_location TEXT NOT NULL,
                  market_id TEXT REFERENCES markets(id) ON DELETE SET NULL,
                  destination_market_name TEXT NOT NULL,
                  quantity_kg REAL NOT NULL,
                  vehicle_type TEXT NOT NULL,
                  distance_km REAL NOT NULL,
                  rate_per_km REAL NOT NULL,
                  loading_unloading_fee REAL NOT NULL DEFAULT 0,
                  trips_required INTEGER NOT NULL DEFAULT 1,
                  estimated_total_cost REAL NOT NULL,
                  assumptions TEXT NOT NULL DEFAULT '{}',
                  created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS reports_complaints (
                  id TEXT PRIMARY KEY,
                  reporter_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
                  category TEXT NOT NULL,
                  subject TEXT NOT NULL,
                  description TEXT NOT NULL,
                  status TEXT NOT NULL DEFAULT 'open',
                  admin_notes TEXT,
                  resolved_by TEXT REFERENCES users(id) ON DELETE SET NULL,
                  created_at TEXT NOT NULL,
                  updated_at TEXT NOT NULL
                );
                """
            )

    def _seed_reference_data(self) -> None:
        now = utc_now_iso()
        with self._lock, self._connect() as conn:
            for name, name_te, category, unit, ag_name in SEED_CROPS:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO crops
                    (id, name, name_te, category, default_unit, agmarknet_commodity, is_active, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (str(uuid.uuid4()), name, name_te, category, unit, ag_name, now, now),
                )
            for (
                name,
                name_te,
                mtype,
                state,
                district,
                address,
                lat,
                lng,
                supported,
                ag_name,
            ) in SEED_MARKETS:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO markets
                    (id, name, name_te, market_type, state, district, address, latitude, longitude, supported_crops, agmarknet_market_name, is_active, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                    """,
                    (
                        str(uuid.uuid4()),
                        name,
                        name_te,
                        mtype,
                        state,
                        district,
                        address,
                        lat,
                        lng,
                        json.dumps(supported),
                        ag_name,
                        now,
                        now,
                    ),
                )

    @staticmethod
    def _row_to_dict(row: Optional[sqlite3.Row]) -> Optional[Dict[str, Any]]:
        if row is None:
            return None
        d = dict(row)
        for key in ("supported_crops", "image_urls", "assumptions", "previous_data", "new_data"):
            if key in d and isinstance(d[key], str):
                try:
                    d[key] = json.loads(d[key])
                except json.JSONDecodeError:
                    pass
        for bool_key in ("is_active", "is_read"):
            if bool_key in d and isinstance(d[bool_key], int):
                d[bool_key] = bool(d[bool_key])
        return d

    def fetch_all(self, query: str, params: tuple = ()) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(query, params).fetchall()
            return [self._row_to_dict(r) for r in rows if r is not None]

    def fetch_one(self, query: str, params: tuple = ()) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(query, params).fetchone()
            return self._row_to_dict(row)

    def execute(self, query: str, params: tuple = ()) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(query, params)

    def import_csv_market_prices(
        self,
        records: List[Dict[str, Any]],
        new_crops: List[Dict[str, Any]],
        backup_path: str,
    ) -> Dict[str, int]:
        """Back up and atomically upsert validated CSV prices and crop references."""
        stats = {"inserted": 0, "updated": 0, "unchanged": 0}
        fields = (
            "market_id",
            "state",
            "district",
            "market_name",
            "crop_id",
            "crop_name",
            "variety",
            "grade",
            "min_price_per_quintal",
            "max_price_per_quintal",
            "modal_price_per_quintal",
            "price_date",
            "price_unit",
            "source_name",
            "source_file",
        )

        with self._lock, self._connect() as conn:
            for record in records:
                existing = conn.execute(
                    "SELECT * FROM imported_market_prices WHERE identity_key = ?",
                    (record["identity_key"],),
                ).fetchone()
                if existing is None:
                    stats["inserted"] += 1
                elif any(existing[field] != record[field] for field in fields):
                    stats["updated"] += 1
                else:
                    stats["unchanged"] += 1

            if stats["inserted"] + stats["updated"] == 0 and not new_crops:
                return stats

            target = Path(backup_path)
            target.parent.mkdir(parents=True, exist_ok=True)
            with sqlite3.connect(str(target)) as backup:
                conn.backup(backup)

            conn.execute("BEGIN IMMEDIATE")
            for crop in new_crops:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO crops
                    (id, name, name_te, category, default_unit, agmarknet_commodity,
                     is_active, created_at, updated_at)
                    VALUES (?, ?, NULL, 'Imported market data', 'quintal', ?, 1, ?, ?)
                    """,
                    (
                        crop["id"],
                        crop["name"],
                        crop["name"],
                        crop["created_at"],
                        crop["created_at"],
                    ),
                )

            for record in records:
                conn.execute(
                    """
                    INSERT INTO imported_market_prices (
                      id, identity_key, market_id, state, district, market_name, crop_id,
                      crop_name, variety, grade, min_price_per_quintal,
                      max_price_per_quintal, modal_price_per_quintal, price_date,
                      price_unit, source_type, source_name, source_file,
                      verification_status, imported_at
                    ) VALUES (
                      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
                      'imported_csv', ?, ?, 'unverified', ?
                    )
                    ON CONFLICT(identity_key) DO UPDATE SET
                      market_id = excluded.market_id,
                      state = excluded.state,
                      district = excluded.district,
                      market_name = excluded.market_name,
                      crop_id = excluded.crop_id,
                      crop_name = excluded.crop_name,
                      variety = excluded.variety,
                      grade = excluded.grade,
                      min_price_per_quintal = excluded.min_price_per_quintal,
                      max_price_per_quintal = excluded.max_price_per_quintal,
                      modal_price_per_quintal = excluded.modal_price_per_quintal,
                      price_unit = excluded.price_unit,
                      source_name = excluded.source_name,
                      source_file = excluded.source_file,
                      imported_at = excluded.imported_at
                    """,
                    (
                        record["id"],
                        record["identity_key"],
                        record["market_id"],
                        record["state"],
                        record["district"],
                        record["market_name"],
                        record["crop_id"],
                        record["crop_name"],
                        record["variety"],
                        record["grade"],
                        record["min_price_per_quintal"],
                        record["max_price_per_quintal"],
                        record["modal_price_per_quintal"],
                        record["price_date"],
                        record["price_unit"],
                        record["source_name"],
                        record["source_file"],
                        record["imported_at"],
                    ),
                )

        return stats

    def get_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        return self.fetch_one("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (email,))

    def get_user_with_profile(self, user_id: str) -> Optional[Dict[str, Any]]:
        user = self.fetch_one("SELECT * FROM users WHERE id = ?", (user_id,))
        if not user:
            return None
        user_safe = {k: v for k, v in user.items() if k != "password_hash"}
        if user_safe["role"] == "farmer":
            user_safe["profile"] = self.fetch_one(
                "SELECT * FROM farmer_profiles WHERE user_id = ?", (user_id,)
            )
        elif user_safe["role"] == "buyer":
            user_safe["profile"] = self.fetch_one(
                "SELECT * FROM buyer_profiles WHERE user_id = ?", (user_id,)
            )
        else:
            user_safe["profile"] = {"full_name": "System Administrator"}
        return user_safe


class SupabaseGateway:
    """
    REST & Auth gateway for Supabase when DATA_BACKEND_MODE=supabase.
    Uses service role key ONLY on the backend after strict FastAPI authorization.
    """

    def __init__(self, settings: Settings):
        self.settings = settings

    @property
    def rest_headers(self) -> Dict[str, str]:
        return {
            "apikey": self.settings.supabase_service_role_key,
            "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    def select(self, table: str, params: Optional[Dict[str, str]] = None) -> List[Dict[str, Any]]:
        resp = requests.get(
            f"{self.settings.supabase_url}/rest/v1/{table}",
            headers=self.rest_headers,
            params=params or {},
            timeout=12,
        )
        resp.raise_for_status()
        return resp.json()

    def insert(self, table: str, payload: Dict[str, Any]) -> Dict[str, Any]:
        resp = requests.post(
            f"{self.settings.supabase_url}/rest/v1/{table}",
            headers=self.rest_headers,
            json=payload,
            timeout=12,
        )
        resp.raise_for_status()
        rows = resp.json()
        return rows[0] if isinstance(rows, list) and rows else rows

    def update(self, table: str, filters: Dict[str, str], payload: Dict[str, Any]) -> List[Dict[str, Any]]:
        resp = requests.patch(
            f"{self.settings.supabase_url}/rest/v1/{table}",
            headers=self.rest_headers,
            params=filters,
            json=payload,
            timeout=12,
        )
        resp.raise_for_status()
        return resp.json()

    def delete(self, table: str, filters: Dict[str, str]) -> None:
        resp = requests.delete(
            f"{self.settings.supabase_url}/rest/v1/{table}",
            headers=self.rest_headers,
            params=filters,
            timeout=12,
        )
        resp.raise_for_status()

    def upload_image(self, path_in_bucket: str, content: bytes, content_type: str) -> str:
        bucket = self.settings.supabase_storage_bucket
        resp = requests.post(
            f"{self.settings.supabase_url}/storage/v1/object/{bucket}/{path_in_bucket}",
            headers={
                "apikey": self.settings.supabase_service_role_key,
                "Authorization": f"Bearer {self.settings.supabase_service_role_key}",
                "Content-Type": content_type,
                "x-upsert": "true",
            },
            data=content,
            timeout=20,
        )
        resp.raise_for_status()
        return f"{self.settings.supabase_url}/storage/v1/object/public/{bucket}/{path_in_bucket}"


_db_instance: Optional[LocalSQLiteStore] = None
_supabase_gateway: Optional[SupabaseGateway] = None


def get_db() -> LocalSQLiteStore:
    global _db_instance
    settings = get_settings()
    if _db_instance is None or _db_instance.db_path != settings.local_sqlite_path:
        _db_instance = LocalSQLiteStore(settings.local_sqlite_path)
    return _db_instance


def reset_db_cache() -> None:
    global _db_instance
    _db_instance = None


def get_supabase_gateway() -> Optional[SupabaseGateway]:
    global _supabase_gateway
    settings = get_settings()
    if settings.data_backend_mode == "supabase" and settings.supabase_configured:
        if _supabase_gateway is None:
            _supabase_gateway = SupabaseGateway(settings)
        return _supabase_gateway
    return None
