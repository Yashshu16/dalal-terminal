from __future__ import annotations

from app.services.command_parser import get_command_suggestions, parse_command


def test_parse_function_codes() -> None:
    assert parse_command("TOP <GO>").view == "overview"
    assert parse_command("OPT").view == "options"
    assert parse_command("FII").view == "fii"
    assert parse_command("PORT").view == "portfolio"
    assert parse_command("MF").view == "mf"
    assert parse_command("NEWS").view == "news"
    assert parse_command("MAP").view == "heatmap"
    assert parse_command("SCR").view == "screener"


def test_parse_symbol_and_function() -> None:
    parsed = parse_command("RIL GP <GO>")
    assert parsed.view == "equity"
    assert parsed.symbol == "RELIANCE"
    assert parsed.function == "GP"

    opt_parsed = parse_command("BANKNIFTY OPT")
    assert opt_parsed.view == "options"
    assert opt_parsed.symbol == "BANKNIFTY"


def test_suggestions_filter() -> None:
    results = get_command_suggestions("TCS")
    assert any("TCS" in r["command"] for r in results)
