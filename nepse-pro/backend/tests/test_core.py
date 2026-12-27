from fastapi.testclient import TestClient

from app.analytics import calculate_nepse_fees, compute_rsi, compute_sma
from app.main import app
from app.security import hash_password, verify_password
from app.signals import evaluate_research_signal

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "provider" in body


def test_core_status_routes():
    home = client.get("/")
    assert home.status_code == 200
    assert home.json() == {"app": "NEPSE PRO", "status": "running"}

    api_health = client.get("/api/v1/health")
    assert api_health.status_code == 200
    assert api_health.json() == {"status": "healthy"}

    market = client.get("/api/v1/market")
    assert market.status_code == 200
    assert market.json()["market"] == "NEPSE"
    assert market.json()["data_status"] in ("not_connected", "configured")

    stock = client.get("/api/v1/stock/nabil")
    assert stock.status_code == 200
    assert stock.json()["symbol"] == "NABIL"
    assert stock.json()["data_status"] in ("not_connected", "configured")


def test_market_snapshot_labels_data_tag():
    res = client.get("/v1/market/snapshot")
    assert res.status_code == 200
    body = res.json()
    assert body["data_tag"] in ("SIMULATED", "DELAYED", "LIVE", "HISTORICAL")
    assert len(body["indices"]) >= 3


def test_password_scrypt_roundtrip():
    pw_hash = hash_password("StrongTestPass!2026")
    assert verify_password("StrongTestPass!2026", pw_hash) is True
    assert verify_password("WrongPass", pw_hash) is False


def test_nepse_fee_calculator_buy_and_sell():
    buy = calculate_nepse_fees("BUY", 100, 500.0)
    assert buy["gross_amount"] == 50_000.0
    assert buy["brokerage_rate"] == 0.0036
    assert buy["dp_charge"] == 25.0
    assert buy["net_amount"] > buy["gross_amount"]

    sell = calculate_nepse_fees("SELL", 100, 600.0, wacc_for_sale=500.0, holding_period="short")
    assert sell["capital_gains_tax"] > 0
    assert sell["net_amount"] < sell["gross_amount"]


def test_indicators_and_signals():
    closes = [100.0 + i * 0.8 for i in range(60)]
    sma = compute_sma(closes, 20)
    assert len(sma) == 41
    assert compute_rsi(closes, 14) > 50
    sig = evaluate_research_signal("NABIL", closes)
    assert "disclaimer" in sig
    assert sig["symbol"] == "NABIL"


def test_admin_audit_requires_auth():
    res = client.get("/v1/admin/audit-logs")
    assert res.status_code == 401
