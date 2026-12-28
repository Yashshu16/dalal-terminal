from __future__ import annotations

import os
from pathlib import Path

from fastapi.testclient import TestClient

os.environ["DATA_MODE"] = "demo"

from app.config import settings
from app.main import app
from app.services.backtester import run_backtest
from app.services.command_parser import parse_command
from app.services.dcf import compute_dcf
from app.services.market_data import _deterministic_series
from app.services.providers import ProviderRegistry


def test_dcf_valuation_and_sensitivity() -> None:
    res = compute_dcf(
        current_price=1200.0,
        base_fcf_cr=50000.0,
        shares_cr=600.0,
        net_debt_cr=40000.0,
        fcf_growth_pct=12.0,
        wacc_pct=11.5,
        terminal_growth_pct=5.0,
    )
    assert res["valuation"]["enterprise_value_cr"] > res["valuation"]["pv_fcf_cr"]
    assert res["valuation"]["fair_value"] > 0
    assert len(res["sensitivity"]["matrix"]) == 5
    assert len(res["sensitivity"]["matrix"][0]) == 5


def test_backtester_runs_without_lookahead() -> None:
    candles = _deterministic_series("RELIANCE", base_price=1300.0, num_bars=260, intraday=False)
    for strat in ("SMA_CROSS", "RSI_MR", "MACD_CROSS", "BB_BREAKOUT"):
        res = run_backtest(candles, strategy=strat, initial_capital=100000.0, slippage_bps=10.0)
        assert len(res["curve"]) == 259
        assert res["metrics"]["max_drawdown_pct"] <= 0.0
        assert res["final_equity"] > 0


def test_provider_registry_masks_secrets(tmp_path: Path) -> None:
    reg = ProviderRegistry(config_path=tmp_path / "providers.local.json")
    reg.save_provider(
        "twelvedata",
        values={"api_key": "sk-super-secret-token-9999"},
        enabled=True,
        set_active=True,
    )
    state = reg.get_public_state()
    td = next(p for p in state["providers"] if p["id"] == "twelvedata")
    assert state["active_market_provider"] == "twelvedata"
    assert td["configured"] is True
    assert "super-secret" not in td["values"]["api_key"]
    assert td["values"]["api_key"].endswith("9999")


def test_v2_command_codes() -> None:
    assert parse_command("MACRO").view == "macro"
    assert parse_command("TCS DCF").view == "dcf"
    assert parse_command("TCS DCF").symbol == "TCS"
    assert parse_command("BT RELIANCE").view == "backtest"
    assert parse_command("CMP").view == "compare"
    assert parse_command("AI INFY").view == "ai"
    assert parse_command("SET").view == "providers"
    assert parse_command("API").view == "providers"


def test_v2_api_endpoints(tmp_path: Path) -> None:
    settings.data_mode = "demo"
    settings.cache_db_path = str(tmp_path / "v2_cache.db")
    with TestClient(app) as client:
        assert client.get("/api/providers").status_code == 200
        macro = client.get("/api/macro")
        assert macro.status_code == 200
        assert len(macro.json()["policy_rates"]) >= 6

        d = client.get("/api/dcf/RELIANCE/defaults")
        assert d.status_code == 200
        dc = client.post("/api/dcf/calc", json=d.json())
        assert dc.status_code == 200
        assert dc.json()["valuation"]["fair_value"] > 0

        bt = client.post("/api/backtest", json={"symbol": "RELIANCE", "strategy": "SMA_CROSS", "range": "1Y"})
        assert bt.status_code == 200
        assert len(bt.json()["curve"]) > 100

        cmp_res = client.get("/api/compare?symbols=RELIANCE,TCS,NIFTY50&range=6M")
        assert cmp_res.status_code == 200
        assert len(cmp_res.json()["series"]) == 3

        ai_res = client.post("/api/ai/analyze", json={"symbol": "RELIANCE", "question": "Summarize trend"})
        assert ai_res.status_code == 200
        assert ai_res.json()["mode"] == "deterministic"
