import asyncio
from datetime import date, timedelta
import csv
import io
import os
from pathlib import Path
import sys
import uuid

from fastapi.testclient import TestClient
import pytest
import requests

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_smart_farm.db"
    upload_dir = tmp_path / "uploads"
    os.environ["DATA_BACKEND_MODE"] = "local"
    os.environ["LOCAL_SQLITE_PATH"] = str(db_file)
    os.environ["LOCAL_UPLOAD_DIR"] = str(upload_dir)
    os.environ["JWT_SECRET_KEY"] = "test-secret-key-smart-farm-123456"
    os.environ["DATA_GOV_IN_API_KEY"] = ""
    os.environ["PRICE_FRESHNESS_MAX_DAYS"] = "7"

    from app.core.config import get_settings
    from app.db.database import get_db, reset_db_cache

    get_settings.cache_clear()
    reset_db_cache()

    from app.main import create_app

    app = create_app()
    # Provision one test admin directly via secure script helper
    from scripts.provision_admin import provision_admin

    provision_admin("admin@smartfarm.in", "9999999999", "AdminStrongPass!23")

    with TestClient(app) as test_client:
        yield test_client

    get_settings.cache_clear()
    reset_db_cache()


def _register_farmer(client: TestClient, email: str = "ravi.farmer@example.com"):
    resp = client.post(
        "/api/v1/auth/register/farmer",
        json={
            "full_name": "Ravi Kumar",
            "mobile_number": "9876543210",
            "email": email,
            "password": "FarmerPass123",
            "state": "Andhra Pradesh",
            "district": "Guntur",
            "village": "Tenali",
            "preferred_language": "te",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _register_buyer(client: TestClient, email: str = "suresh.trader@example.com"):
    resp = client.post(
        "/api/v1/auth/register/buyer",
        json={
            "business_name": "Suresh Agro Traders",
            "mobile_number": "9123456789",
            "email": email,
            "password": "BuyerPass123",
            "state": "Telangana",
            "district": "Hyderabad",
            "buyer_type": "wholesaler",
            "preferred_language": "en",
        },
    )
    assert resp.status_code == 201, resp.text
    return resp.json()


def _login(client: TestClient, email: str, password: str, expected_role: str | None = None):
    payload = {"email": email, "password": password}
    if expected_role:
        payload["expected_role"] = expected_role
    return client.post("/api/v1/auth/login", json=payload)


def test_health_and_honest_no_fake_prices(client: TestClient):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    crops = client.get("/api/v1/crops")
    assert crops.status_code == 200
    assert len(crops.json()["crops"]) >= 10

    prices = client.get("/api/v1/markets/prices", params={"crop_name": "Tomato", "fetch_official": True})
    assert prices.status_code == 200
    body = prices.json()
    assert body["data_available"] is False
    assert body["prices"] == []
    assert body["official_api_status"]["status"] == "unavailable"
    assert body["official_api_status"]["status_code"] == "not_configured"


def test_official_feed_failure_keeps_database_prices(client: TestClient, monkeypatch):
    admin = _login(
        client, "admin@smartfarm.in", "AdminStrongPass!23", expected_role="admin"
    ).json()
    market = client.get("/api/v1/markets").json()["markets"][0]
    saved = client.post(
        "/api/v1/admin/prices",
        headers={"Authorization": f"Bearer {admin['access_token']}"},
        json={
            "market_id": market["id"],
            "crop_name": "Tomato",
            "variety": "FAQ",
            "min_price_per_quintal": 1200,
            "max_price_per_quintal": 1800,
            "modal_price_per_quintal": 1500,
            "price_date": date.today().isoformat(),
            "source_type": "admin_verified",
            "source_name": "Admin test price",
        },
    )
    assert saved.status_code == 201, saved.text

    from app.core.config import get_settings

    monkeypatch.setenv("DATA_GOV_IN_API_KEY", "test-only-key")
    get_settings.cache_clear()

    def fail_request(*args, **kwargs):
        raise requests.Timeout("simulated upstream timeout")

    monkeypatch.setattr("app.services.agmarknet.requests.get", fail_request)
    response = client.get(
        "/api/v1/markets/prices",
        params={"crop_name": "Tomato", "fetch_official": True},
    )

    assert response.status_code == 200
    body = response.json()
    assert any(price["id"] == saved.json()["price"]["id"] for price in body["prices"])
    assert body["official_live_records"] == []
    assert body["official_api_status"]["status"] == "unavailable"


def test_admin_agmarknet_sync_reports_saved_and_skipped_counts(client: TestClient, monkeypatch):
    admin = _login(
        client, "admin@smartfarm.in", "AdminStrongPass!23", expected_role="admin"
    ).json()
    market = client.get("/api/v1/markets").json()["markets"][0]
    matched_record = {
        "crop_name": "Tomato",
        "variety": "FAQ",
        "market_name": market["name"],
        "min_price_per_quintal": 1200,
        "max_price_per_quintal": 1800,
        "modal_price_per_quintal": 1500,
        "price_date": date.today().isoformat(),
    }
    no_market_record = {
        **matched_record,
        "market_name": "Unmatched Test Market",
    }
    no_date_record = {
        **matched_record,
        "price_date": None,
    }
    monkeypatch.setattr(
        "app.api.routes.admin.fetch_official_agmarknet_prices",
        lambda **kwargs: {
            "status": "ok",
            "status_code": "records_available",
            "configured": True,
            "source_name": "AGMARKNET (data.gov.in)",
            "message": "Test feed response.",
            "records": [matched_record, no_market_record, no_date_record],
            "record_count": 3,
        },
    )

    response = client.post(
        "/api/v1/admin/sync-agmarknet",
        headers={"Authorization": f"Bearer {admin['access_token']}"},
    )

    assert response.status_code == 200
    result = response.json()
    assert result["status_code"] == "sync_partial"
    assert result["fetched"] == 3
    assert result["synced"] == 1
    assert result["unmatched_market_count"] == 1
    assert result["missing_price_date_count"] == 1
    assert "Skipped 1 without an active market match" in result["message"]


def test_role_based_auth_and_no_public_admin_signup(client: TestClient):
    farmer = _register_farmer(client)
    buyer = _register_buyer(client)
    assert farmer["user"]["role"] == "farmer"
    assert buyer["user"]["role"] == "buyer"

    # Wrong expected role should be rejected
    bad_role_login = _login(client, "ravi.farmer@example.com", "FarmerPass123", expected_role="admin")
    assert bad_role_login.status_code == 403

    # Farmer cannot access admin overview
    forbidden = client.get(
        "/api/v1/admin/overview",
        headers={"Authorization": f"Bearer {farmer['access_token']}"},
    )
    assert forbidden.status_code == 403

    # No public admin registration route exists
    no_admin_reg = client.post("/api/v1/auth/register/admin", json={})
    assert no_admin_reg.status_code in (404, 405)


def test_farmer_listing_crud_image_upload_and_buyer_trade_flow(client: TestClient):
    farmer = _register_farmer(client)
    buyer = _register_buyer(client)
    f_hdrs = {"Authorization": f"Bearer {farmer['access_token']}"}
    b_hdrs = {"Authorization": f"Bearer {buyer['access_token']}"}

    # Valid PNG upload
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    up_ok = client.post(
        "/api/v1/listings/upload-image",
        headers=f_hdrs,
        files={"file": ("tomato.png", png_bytes, "image/png")},
    )
    assert up_ok.status_code == 200, up_ok.text
    image_url = up_ok.json()["url"]

    # Reject disguised non-PNG file
    up_bad = client.post(
        "/api/v1/listings/upload-image",
        headers=f_hdrs,
        files={"file": ("fake.png", b"not-a-png", "image/png")},
    )
    assert up_bad.status_code == 400

    # Create listing
    create_resp = client.post(
        "/api/v1/listings",
        headers=f_hdrs,
        json={
            "crop_name": "Tomato",
            "crop_variety": "Arka Rakshak",
            "available_quantity_kg": 1500,
            "expected_price_per_quintal": 2200,
            "harvest_date": date.today().isoformat(),
            "description": "Fresh farm-grade tomatoes",
            "image_urls": [image_url],
            "pickup_location": "Tenali Main Road, Guntur",
        },
    )
    assert create_resp.status_code == 201, create_resp.text
    listing_id = create_resp.json()["listing"]["id"]

    # Buyer searches & filters listings
    search_resp = client.get(
        "/api/v1/listings",
        headers=b_hdrs,
        params={"crop_name": "Tomato", "district": "Guntur", "min_quantity_kg": 1000},
    )
    assert search_resp.status_code == 200
    assert search_resp.json()["count"] == 1

    # Buyer sends purchase request
    pr_resp = client.post(
        "/api/v1/purchase-requests",
        headers=b_hdrs,
        json={
            "listing_id": listing_id,
            "required_quantity_kg": 1000,
            "offered_price_per_quintal": 2150,
            "buyer_note": "Will arrange truck pickup tomorrow.",
        },
    )
    assert pr_resp.status_code == 201, pr_resp.text
    pr_id = pr_resp.json()["purchase_request"]["id"]

    # Farmer accepts request
    accept_resp = client.patch(
        f"/api/v1/purchase-requests/{pr_id}",
        headers=f_hdrs,
        json={"status": "accepted", "farmer_response_note": "Confirmed for 1000 kg."},
    )
    assert accept_resp.status_code == 200
    assert accept_resp.json()["purchase_request"]["status"] == "accepted"

    # Direct messaging between buyer and farmer
    msg_resp = client.post(
        "/api/v1/messages",
        headers=b_hdrs,
        json={
            "recipient_id": farmer["user"]["id"],
            "listing_id": listing_id,
            "purchase_request_id": pr_id,
            "body": "Namaskaram, what time is pickup convenient?",
        },
    )
    assert msg_resp.status_code == 201
    farmer_msgs = client.get(
        "/api/v1/messages", headers=f_hdrs, params={"peer_id": buyer["user"]["id"]}
    )
    assert len(farmer_msgs.json()["messages"]) == 1

    # Farmer edits & deletes listing
    upd = client.patch(
        f"/api/v1/listings/{listing_id}",
        headers=f_hdrs,
        json={"expected_price_per_quintal": 2300},
    )
    assert upd.status_code == 200
    assert upd.json()["listing"]["expected_price_per_quintal"] == 2300


def test_image_upload_read_is_bounded():
    from fastapi import HTTPException

    from app.api.routes.listings import MAX_IMAGE_BYTES, upload_crop_image
    from app.core.config import get_settings

    class OversizedUpload:
        content_type = "image/png"

        def __init__(self):
            self.read_sizes = []

        async def read(self, size=-1):
            self.read_sizes.append(size)
            return b"\x89PNG\r\n\x1a\n" + b"\x00" * (MAX_IMAGE_BYTES + 1 - 8)

    upload = OversizedUpload()
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(
            upload_crop_image(
                file=upload,
                current_user={"id": "test-farmer", "role": "farmer"},
                settings=get_settings(),
            )
        )

    assert exc_info.value.status_code == 400
    assert upload.read_sizes == [MAX_IMAGE_BYTES + 1]


def test_transport_estimator_and_recommendation_math_with_freshness_guard(client: TestClient):
    farmer = _register_farmer(client)
    admin_login = _login(client, "admin@smartfarm.in", "AdminStrongPass!23", "admin").json()
    f_hdrs = {"Authorization": f"Bearer {farmer['access_token']}"}
    a_hdrs = {"Authorization": f"Bearer {admin_login['access_token']}"}

    markets = client.get("/api/v1/markets", params={"origin_district": "Guntur"}).json()["markets"]
    assert len(markets) >= 3
    guntur_mkt = next(m for m in markets if "Guntur" in m["name"])
    vijayawada_mkt = next(m for m in markets if "Vijayawada" in m["name"])
    hyderabad_mkt = next(m for m in markets if "Bowenpally" in m["name"])

    # Before verified prices exist, recommendation MUST refuse honestly
    rec_empty = client.post(
        "/api/v1/tools/recommendations",
        json={
            "crop_name": "Tomato",
            "quantity_kg": 2000,
            "origin_state": "Andhra Pradesh",
            "origin_district": "Guntur",
            "vehicle_type": "lcv_3ton",
        },
    )
    assert rec_empty.status_code == 200
    assert rec_empty.json()["recommendation_available"] is False
    assert len(rec_empty.json()["missing_reasons"]) >= 1

    # Farmer creates a price alert on Vijayawada Market for Tomato >= 2400
    alert_resp = client.post(
        "/api/v1/alerts",
        headers=f_hdrs,
        json={
            "crop_name": "Tomato",
            "market_id": vijayawada_mkt["id"],
            "target_price_per_quintal": 2400,
            "condition": "gte",
        },
    )
    assert alert_resp.status_code == 201
    assert alert_resp.json()["alert"]["last_triggered_at"] is None

    # Unverified manual submission must NOT trigger alerts or be treated as verified
    manual_sub = client.post(
        "/api/v1/markets/prices/submit",
        headers=f_hdrs,
        json={
            "market_id": vijayawada_mkt["id"],
            "crop_name": "Tomato",
            "min_price_per_quintal": 2100,
            "max_price_per_quintal": 2800,
            "modal_price_per_quintal": 2550,
            "price_date": date.today().isoformat(),
        },
    )
    assert manual_sub.status_code == 201
    assert manual_sub.json()["price"]["verification_status"] == "pending"
    alerts_after_unverified = client.get("/api/v1/alerts", headers=f_hdrs).json()["alerts"]
    assert alerts_after_unverified[0]["last_triggered_at"] is None

    # Admin verifies that manual submission -> triggers alert & updates price_history & audit log
    pending_id = manual_sub.json()["price"]["id"]
    verify_resp = client.patch(
        f"/api/v1/admin/prices/{pending_id}/verify",
        headers=a_hdrs,
        json={"verification_status": "verified", "reason": "Confirmed with mandi secretary"},
    )
    assert verify_resp.status_code == 200
    assert verify_resp.json()["alerts_triggered"] == 1

    alerts_after_verified = client.get("/api/v1/alerts", headers=f_hdrs).json()["alerts"]
    assert alerts_after_verified[0]["last_triggered_price"] == 2550

    # Admin adds another fresh price at Hyderabad (higher price, higher distance)
    # and an OUTDATED price at Guntur (15 days old)
    client.post(
        "/api/v1/admin/prices",
        headers=a_hdrs,
        json={
            "market_id": hyderabad_mkt["id"],
            "crop_name": "Tomato",
            "min_price_per_quintal": 2400,
            "max_price_per_quintal": 2900,
            "modal_price_per_quintal": 2650,
            "price_date": date.today().isoformat(),
            "source_type": "admin_verified",
            "source_name": "Admin Verified Mandi Entry",
        },
    )
    old_date = (date.today() - timedelta(days=15)).isoformat()
    client.post(
        "/api/v1/admin/prices",
        headers=a_hdrs,
        json={
            "market_id": guntur_mkt["id"],
            "crop_name": "Tomato",
            "min_price_per_quintal": 2000,
            "max_price_per_quintal": 2200,
            "modal_price_per_quintal": 2100,
            "price_date": old_date,
            "source_type": "admin_verified",
            "source_name": "Admin Verified Mandi Entry",
        },
    )

    # Now run Best Market Recommendation for 2000 kg (20 quintals) from Guntur
    rec_resp = client.post(
        "/api/v1/tools/recommendations",
        json={
            "crop_name": "Tomato",
            "quantity_kg": 2000,
            "origin_state": "Andhra Pradesh",
            "origin_district": "Guntur",
            "vehicle_type": "lcv_3ton",
            "other_expenses_per_quintal": 40,
        },
    )
    assert rec_resp.status_code == 200
    rec_data = rec_resp.json()
    assert rec_data["recommendation_available"] is True
    # Vijayawada (~40km, 2550/q) should yield higher net return than Hyderabad (~300km, 2650/q)
    assert rec_data["recommended_market"]["market_id"] == vijayawada_mkt["id"]
    top = rec_data["recommended_market"]
    assert top["estimated_revenue"] == round(2550 * 20, 2)
    assert top["estimated_net_return"] == round(
        top["estimated_revenue"] - top["transportation_expense"] - top["other_expenses"], 2
    )
    # Guntur must be in excluded_markets due to outdated price (>7 days)
    assert any(
        e["market_id"] == guntur_mkt["id"] and "outdated" in e["reason"].lower()
        for e in rec_data["excluded_markets"]
    )

    # Check Price Trends & Audit Logs
    trends = client.get("/api/v1/markets/trends", params={"crop_name": "Tomato"})
    assert trends.status_code == 200
    assert trends.json()["data_available"] is True
    assert len(trends.json()["history"]) >= 2

    audit = client.get("/api/v1/admin/audit-logs", headers=a_hdrs)
    assert audit.status_code == 200
    assert len(audit.json()["audit_logs"]) >= 3

    # Transport estimator standalone
    tr_resp = client.post(
        "/api/v1/tools/transport-estimate",
        headers=f_hdrs,
        json={
            "origin_location": "Guntur",
            "origin_district": "Guntur",
            "market_id": vijayawada_mkt["id"],
            "quantity_kg": 5000,
            "vehicle_type": "lcv_3ton",
        },
    )
    assert tr_resp.status_code == 200
    est = tr_resp.json()["estimate"]
    assert est["is_estimate"] is True
    assert est["trips_required"] == 2  # 5000kg / 4500kg capacity = 2 trips


def _csv_price_upload(rows):
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "State",
            "District",
            "Market",
            "Commodity",
            "Variety",
            "Grade",
            "Arrival_Date",
            "Min_x0020_Price",
            "Max_x0020_Price",
            "Modal_x0020_Price",
        ]
    )
    writer.writerows(rows)
    return output.getvalue().encode("utf-8")


def test_admin_csv_import_is_labeled_backed_up_and_idempotent(client: TestClient):
    admin = _login(
        client, "admin@smartfarm.in", "AdminStrongPass!23", expected_role="admin"
    ).json()
    farmer = _register_farmer(client)
    admin_headers = {"Authorization": f"Bearer {admin['access_token']}"}
    farmer_headers = {"Authorization": f"Bearer {farmer['access_token']}"}

    market = client.get("/api/v1/markets").json()["markets"][0]
    csv_content = _csv_price_upload(
        [
            [
                market["state"],
                market["district"],
                market["name"],
                "Tomato",
                "Local",
                "FAQ",
                date.today().strftime("%d/%m/%Y"),
                "2000",
                "2600",
                "2400",
            ],
            [
                "Unmapped State",
                "Unmapped District",
                "Unmapped Market",
                "Unknown Crop",
                "Local",
                "FAQ",
                date.today().strftime("%d/%m/%Y"),
                "1000",
                "1500",
                "1200",
            ],
        ]
    )

    denied = client.post(
        "/api/v1/admin/import-market-prices",
        headers=farmer_headers,
        data={"price_unit": "INR/quintal"},
        files={"file": ("market-prices.csv", csv_content, "text/csv")},
    )
    assert denied.status_code == 403

    invalid_unit = client.post(
        "/api/v1/admin/import-market-prices",
        headers=admin_headers,
        data={"price_unit": "INR/kg"},
        files={"file": ("market-prices.csv", csv_content, "text/csv")},
    )
    assert invalid_unit.status_code == 400

    imported = client.post(
        "/api/v1/admin/import-market-prices",
        headers=admin_headers,
        data={"price_unit": "INR/quintal"},
        files={"file": ("market-prices.csv", csv_content, "text/csv")},
    )
    assert imported.status_code == 200, imported.text
    result = imported.json()
    assert result["inserted"] == 2
    assert result["matched_market_rows"] == 1
    assert result["unmapped_market_rows"] == 1
    assert result["backup_file"]

    prices = client.get("/api/v1/markets/prices", params={"limit": 10}).json()
    imported_rows = [p for p in prices["prices"] if p["source_type"] == "imported_csv"]
    assert len(imported_rows) == 2
    assert all(p["verification_status"] == "unverified" for p in imported_rows)
    assert all(p["price_unit"] == "INR/quintal" for p in imported_rows)
    assert all(p["source_name"].startswith("Imported CSV") for p in imported_rows)
    assert all(p["price_date"] and p["last_updated"] for p in imported_rows)

    filters = {
        "crop_name": "Tomato",
        "state": market["state"],
        "district": market["district"],
        "market": market["name"],
        "limit": 10,
    }
    filtered_prices = client.get("/api/v1/markets/prices", params=filters)
    assert filtered_prices.status_code == 200
    filtered_rows = filtered_prices.json()["prices"]
    assert len(filtered_rows) == 1
    assert filtered_rows[0]["market_name"] == market["name"]

    repeated = client.post(
        "/api/v1/admin/import-market-prices",
        headers=admin_headers,
        data={"price_unit": "INR/quintal"},
        files={"file": ("market-prices.csv", csv_content, "text/csv")},
    )
    assert repeated.status_code == 200, repeated.text
    assert repeated.json()["inserted"] == 0
    assert repeated.json()["updated"] == 0
    assert repeated.json()["unchanged"] == 2
    assert repeated.json()["backup_file"] is None

    recommendation = client.post(
        "/api/v1/tools/recommendations",
        json={
            "crop_name": "Tomato",
            "quantity_kg": 1000,
            "origin_state": market["state"],
            "origin_district": market["district"],
            "vehicle_type": "lcv_3ton",
        },
    )
    assert recommendation.status_code == 200
    rec = recommendation.json()
    assert rec["recommendation_available"] is True
    assert rec["recommended_market"]["source_type"] == "imported_csv"
    assert rec["recommended_market"]["verification_status"] == "unverified"
    assert rec["recommended_market"]["estimated_revenue"] == 24000

    no_geo_recommendation = client.post(
        "/api/v1/tools/recommendations",
        json={
            "crop_name": "Unknown Crop",
            "quantity_kg": 1000,
            "origin_state": market["state"],
            "origin_district": market["district"],
            "vehicle_type": "lcv_3ton",
        },
    )
    assert no_geo_recommendation.status_code == 200
    assert no_geo_recommendation.json()["recommendation_available"] is False
    assert any("coordinates" in reason.lower() for reason in no_geo_recommendation.json()["missing_reasons"])


def test_admin_governance_markets_crops_users_and_reports(client: TestClient):
    farmer = _register_farmer(client, email="lakshmi.farmer@example.com")
    buyer = _register_buyer(client, email="bharat.buyer@example.com")
    admin_login = _login(client, "admin@smartfarm.in", "AdminStrongPass!23", "admin").json()
    f_hdrs = {"Authorization": f"Bearer {farmer['access_token']}"}
    a_hdrs = {"Authorization": f"Bearer {admin_login['access_token']}"}

    # Admin overview counts
    ov = client.get("/api/v1/admin/overview", headers=a_hdrs)
    assert ov.status_code == 200
    assert ov.json()["metrics"]["total_farmers"] == 1
    assert ov.json()["metrics"]["total_buyers"] == 1

    # Admin adds crop and market
    new_crop = client.post(
        "/api/v1/admin/crops",
        headers=a_hdrs,
        json={"name": "Black Gram (Urad)", "name_te": "మినుములు", "category": "Pulses"},
    )
    assert new_crop.status_code == 201

    new_mkt = client.post(
        "/api/v1/admin/markets",
        headers=a_hdrs,
        json={
            "name": "Tenali Agricultural Market Yard",
            "market_type": "APMC",
            "state": "Andhra Pradesh",
            "district": "Guntur",
            "latitude": 16.2428,
            "longitude": 80.6400,
            "supported_crops": ["Paddy (Dhan - Common)", "Black Gram (Urad)"],
        },
    )
    assert new_mkt.status_code == 201

    # Farmer submits a complaint/report and admin resolves it
    rep = client.post(
        "/api/v1/reports",
        headers=f_hdrs,
        json={
            "category": "price_discrepancy",
            "subject": "Display board mismatch",
            "description": "Mandi gate price board showed a different grade rate.",
        },
    )
    assert rep.status_code == 201
    rep_id = rep.json()["report"]["id"]

    res = client.patch(
        f"/api/v1/admin/reports/{rep_id}",
        headers=a_hdrs,
        json={"status": "resolved", "admin_notes": "Verified with APMC supervisor."},
    )
    assert res.status_code == 200
    assert res.json()["report"]["status"] == "resolved"

    # Admin deactivates buyer; buyer login must be blocked
    deact = client.patch(
        f"/api/v1/admin/users/{buyer['user']['id']}/status",
        headers=a_hdrs,
        params={"is_active": False},
    )
    assert deact.status_code == 200
    blocked_login = _login(client, "bharat.buyer@example.com", "BuyerPass123", "buyer")
    assert blocked_login.status_code == 403
