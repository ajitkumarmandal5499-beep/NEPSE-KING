from typing import Any
from app.analytics import compute_rsi, compute_sma


DISCLAIMER = "Research signal only; not investment advice. Past simulated behavior does not guarantee future returns."


def evaluate_research_signal(symbol: str, closes: list[float]) -> dict[str, Any]:
    if len(closes) < 50:
        return {
            "symbol": symbol.upper(),
            "signal": "INSUFFICIENT_DATA",
            "rsi_14": compute_rsi(closes),
            "disclaimer": DISCLAIMER,
        }
    sma20 = compute_sma(closes, 20)[-1]
    sma50 = compute_sma(closes, 50)[-1]
    rsi = compute_rsi(closes, 14)
    last = closes[-1]

    if last > sma20 > sma50 and rsi < 70:
        label = "BULLISH_TREND_WATCH"
    elif last < sma20 < sma50 and rsi > 30:
        label = "BEARISH_TREND_WATCH"
    elif rsi <= 30:
        label = "OVERSOLD_REVERSAL_WATCH"
    elif rsi >= 70:
        label = "OVERBOUGHT_RISK_WATCH"
    else:
        label = "NEUTRAL_RANGE"

    return {
        "symbol": symbol.upper(),
        "signal": label,
        "last_close": round(last, 2),
        "sma_20": sma20,
        "sma_50": sma50,
        "rsi_14": rsi,
        "disclaimer": DISCLAIMER,
    }
