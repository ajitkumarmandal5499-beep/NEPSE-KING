import pandas as pd
import pytest

from app.scanner.engine import (
    IndicatorCache,
    compile_formula_to_ast,
    compute_indicator,
    evaluate_ast,
)


def _sample_df(n: int = 60, start: float = 100.0, step: float = 1.5, vol: float = 2000.0) -> pd.DataFrame:
    rows = []
    for i in range(n):
        c = start + i * step
        rows.append({
            "open": c - 0.5,
            "high": c + 2.0,
            "low": c - 2.0,
            "close": c,
            "volume": vol + (i % 5) * 100,
        })
    return pd.DataFrame(rows)


def test_core_indicators():
    df = _sample_df(60)
    sma20 = compute_indicator(df, "SMA", 20)
    assert sma20[18] is None
    assert sma20[-1] is not None
    ema20 = compute_indicator(df, "EMA", 20)
    assert ema20[-1] is not None
    rsi14 = compute_indicator(df, "RSI", 14)
    assert rsi14[-1] is not None and 90.0 <= rsi14[-1] <= 100.0
    bb_up = compute_indicator(df, "BB_UPPER", 20)
    bb_lo = compute_indicator(df, "BB_LOWER", 20)
    assert bb_up[-1] > bb_lo[-1]  # type: ignore[operator]
    assert compute_indicator(df, "RVOL", 20)[-1] is not None


def test_safe_ast_and_not_logic():
    df = _sample_df(60)
    cache = IndicatorCache()
    ast = compile_formula_to_ast("CLOSE > EMA(20) AND NOT (RSI(14) < 30)")
    res = evaluate_ast(ast, df, len(df) - 1, "NABIL", "1D", cache)
    assert res == 1.0

    # Ensure cache key was populated
    assert cache.get(cache.key("NABIL", "1D", "EMA", 20)) is not None

    with pytest.raises(ValueError):
        compile_formula_to_ast("eval('1+1')")
    with pytest.raises(ValueError):
        compile_formula_to_ast("UNKNOWN_IND(14) > 1")
