from __future__ import annotations

import os
from pathlib import Path

from fastapi.testclient import TestClient

os.environ["DATA_MODE"] = "demo"

from app.config import settings
from app.main import app


def test_core_endpoints_offline_mode(tmp_path: Path) -> None:
    settings.data_mode = "demo"
    settings.cache_db_path = str(tmp_path / "test_cache.db")

    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["status"] == "ok"

        ov = client.get("/api/overview")
        assert ov.status_code == 200
        assert len(ov.json()["indices"]) >= 6
        assert len(ov.json()["top_gainers"]) == 6

        hist = client.get("/api/history/RELIANCE?range=6M")
        assert hist.status_code == 200
        body = hist.json()
        assert body["symbol"] == "RELIANCE"
        assert len(body["candles"]) >= 50
        assert "rsi14" in body["indicators"]["summary"]

        opt = client.get("/api/options/NIFTY")
        assert opt.status_code == 200
        assert opt.json()["pcr_oi"] > 0
        assert opt.json()["max_pain"] > 0

        fii = client.get("/api/fii-dii")
        assert fii.status_code == 200
        assert len(fii.json()["rows"]) >= 5

        scr = client.get("/api/screener?sector=Banking&sort_by=market_cap_cr")
        assert scr.status_code == 200
        assert scr.json()["count"] >= 3

        mf = client.get("/api/mf/122639")
        assert mf.status_code == 200
        assert mf.json()["latest_nav"] > 0

        news = client.get("/api/news")
        assert news.status_code == 200
        assert news.json()["count"] >= 5

        port = client.post(
            "/api/portfolio/analyze",
            json={"positions": [{"symbol": "RELIANCE", "qty": 10, "avg_price": 1200}]},
        )
        assert port.status_code == 200
        assert port.json()["summary"]["current_value"] > 0
