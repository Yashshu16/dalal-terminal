from __future__ import annotations

import math

from app.services.options_analytics import black_scholes_greeks, compute_max_pain


def test_put_call_parity() -> None:
    """Verify C - P == S - K * exp(-rT) under Black-Scholes-Merton."""
    s, k, t, r, iv = 24000.0, 24000.0, 30 / 365.0, 0.068, 0.14
    ce = black_scholes_greeks(s, k, t, r, iv, "CE")
    pe = black_scholes_greeks(s, k, t, r, iv, "PE")
    lhs = ce["price"] - pe["price"]
    rhs = s - k * math.exp(-r * t)
    assert abs(lhs - rhs) < 0.25


def test_greeks_bounds() -> None:
    ce = black_scholes_greeks(24500.0, 24500.0, 14 / 365.0, 0.068, 0.15, "CE")
    pe = black_scholes_greeks(24500.0, 24500.0, 14 / 365.0, 0.068, 0.15, "PE")
    assert 0.45 < ce["delta"] < 0.60
    assert -0.55 < pe["delta"] < -0.40
    assert ce["gamma"] > 0
    assert ce["vega"] > 0
    assert ce["theta"] < 0
    assert abs((ce["delta"] - pe["delta"]) - 1.0) < 0.01


def test_max_pain_calculation() -> None:
    rows = [
        {"strike": 23800, "ce": {"oi": 1000}, "pe": {"oi": 5000}},
        {"strike": 24000, "ce": {"oi": 8000}, "pe": {"oi": 8000}},
        {"strike": 24200, "ce": {"oi": 6000}, "pe": {"oi": 1000}},
    ]
    assert compute_max_pain(rows) == 24000
