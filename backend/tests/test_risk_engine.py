from __future__ import annotations

import numpy as np

from app.services.risk_engine import compute_return_metrics


def test_return_metrics_identical_series_beta_one() -> None:
    rng = np.random.default_rng(42)
    bench = rng.normal(0.0006, 0.01, size=252)
    metrics = compute_return_metrics(bench, bench)
    assert abs(metrics["beta"] - 1.0) < 0.01
    assert metrics["max_drawdown_pct"] <= 0.0
    assert metrics["var_95_daily_pct"] < 0.0
    assert metrics["annualized_vol_pct"] > 0.0


def test_return_metrics_short_series_safe() -> None:
    metrics = compute_return_metrics(np.array([0.01, -0.01]), np.array([0.01, -0.01]))
    assert metrics["beta"] == 1.0
    assert metrics["sharpe_ratio"] == 0.0
