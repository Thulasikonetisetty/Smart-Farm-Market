import requests

from app.core.config import Settings
from app.services.agmarknet import fetch_official_agmarknet_prices


def _settings(api_key="test-only-key"):
    return Settings(
        data_gov_in_api_key=api_key,
        data_gov_in_resource_id="9ef84268-d588-465a-a308-a864a43d0070",
        data_gov_in_base_url="https://api.data.gov.in/resource",
    )


class _Response:
    def __init__(self, status_code, payload=None):
        self.status_code = status_code
        self.payload = payload

    def json(self):
        return self.payload


def test_fetch_official_prices_normalizes_real_feed_fields(monkeypatch):
    calls = {}

    def fake_get(url, *, params, timeout):
        calls.update(url=url, params=params, timeout=timeout)
        return _Response(
            200,
            {
                "records": [
                    {
                        "state": "Andhra Pradesh",
                        "district": "Guntur",
                        "market": "Guntur",
                        "commodity": "Tomato",
                        "variety": "Hybrid",
                        "arrival_date": "20/11/2025",
                        "min_price": "1200",
                        "max_price": "1800",
                        "modal_price": "1500",
                    }
                ]
            },
        )

    monkeypatch.setattr("app.services.agmarknet.requests.get", fake_get)
    result = fetch_official_agmarknet_prices(
        _settings(), commodity="Tomato", state="Andhra Pradesh", district="Guntur"
    )

    assert calls["url"] == "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
    assert calls["params"]["api-key"] == "test-only-key"
    assert calls["params"]["format"] == "json"
    assert calls["params"]["filters[commodity]"] == "Tomato"
    assert calls["params"]["filters[state]"] == "Andhra Pradesh"
    assert calls["params"]["filters[district]"] == "Guntur"
    assert calls["timeout"] == 10
    assert result["status"] == "ok"
    assert result["status_code"] == "records_available"
    assert result["record_count"] == 1
    assert result["records"] == [
        {
            "crop_name": "Tomato",
            "variety": "Hybrid",
            "state": "Andhra Pradesh",
            "district": "Guntur",
            "market_name": "Guntur",
            "min_price_per_quintal": 1200.0,
            "max_price_per_quintal": 1800.0,
            "modal_price_per_quintal": 1500.0,
            "price_date": "2025-11-20",
            "source_type": "official_api",
            "source_name": "AGMARKNET (data.gov.in)",
            "verification_status": "verified",
        }
    ]


def test_missing_api_key_returns_unavailable_without_request(monkeypatch):
    def fail_if_called(*args, **kwargs):
        raise AssertionError("API request must not run without a key")

    monkeypatch.setattr("app.services.agmarknet.requests.get", fail_if_called)
    result = fetch_official_agmarknet_prices(_settings(api_key=""), commodity="Tomato")

    assert result["status"] == "unavailable"
    assert result["status_code"] == "not_configured"
    assert result["configured"] is False
    assert result["records"] == []
    assert "DATA_GOV_IN_API_KEY" in result["message"]


def test_api_timeout_returns_safe_error_and_no_records(monkeypatch):
    def fail_request(*args, **kwargs):
        raise requests.Timeout("request URL included test-only-key")

    monkeypatch.setattr("app.services.agmarknet.requests.get", fail_request)
    result = fetch_official_agmarknet_prices(_settings())

    assert result["status"] == "unavailable"
    assert result["status_code"] == "connection_error"
    assert result["configured"] is True
    assert result["records"] == []
    assert "Timeout" in result["message"]
    assert "test-only-key" not in result["message"]


def test_http_failure_returns_status_without_records(monkeypatch):
    monkeypatch.setattr(
        "app.services.agmarknet.requests.get",
        lambda *args, **kwargs: _Response(503),
    )

    result = fetch_official_agmarknet_prices(_settings())

    assert result["status"] == "error"
    assert result["status_code"] == "http_error"
    assert result["http_status"] == 503
    assert result["records"] == []
    assert "HTTP 503" in result["message"]


def test_invalid_prices_are_skipped_and_missing_date_stays_missing(monkeypatch):
    monkeypatch.setattr(
        "app.services.agmarknet.requests.get",
        lambda *args, **kwargs: _Response(
            200,
            {
                "records": [
                    {
                        "commodity": "Tomato",
                        "market": "Guntur",
                        "min_price": "0",
                        "max_price": "1800",
                        "modal_price": "1500",
                    },
                    {
                        "commodity": "Onion",
                        "market": "Guntur",
                        "min_price": "1000",
                        "max_price": "1800",
                        "modal_price": "1500",
                    },
                ]
            },
        ),
    )

    result = fetch_official_agmarknet_prices(_settings())

    assert len(result["records"]) == 1
    assert result["record_count"] == 1
    assert result["records"][0]["crop_name"] == "Onion"
    assert result["records"][0]["price_date"] is None


def test_empty_and_malformed_feed_responses_have_distinct_status_codes(monkeypatch):
    monkeypatch.setattr(
        "app.services.agmarknet.requests.get",
        lambda *args, **kwargs: _Response(200, {"records": []}),
    )
    empty = fetch_official_agmarknet_prices(_settings())
    assert empty["status_code"] == "no_records"
    assert empty["record_count"] == 0

    monkeypatch.setattr(
        "app.services.agmarknet.requests.get",
        lambda *args, **kwargs: _Response(200, {"unexpected": []}),
    )
    malformed = fetch_official_agmarknet_prices(_settings())
    assert malformed["status_code"] == "invalid_response"
    assert malformed["record_count"] == 0
