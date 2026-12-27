from typing import Literal

SEBON_FEE_RATE = 0.00015
DP_CHARGE_NPR = 25.0
CGT_SHORT_RATE = 0.075
CGT_LONG_RATE = 0.05


def get_brokerage_rate(gross_amount: float) -> float:
    if gross_amount <= 50_000:
        return 0.0036
    if gross_amount <= 500_000:
        return 0.0033
    if gross_amount <= 2_000_000:
        return 0.0031
    if gross_amount <= 10_000_000:
        return 0.0027
    return 0.0024


def calculate_nepse_fees(
    side: Literal["BUY", "SELL", "BONUS", "RIGHT"],
    quantity: int,
    price: float,
    wacc_for_sale: float = 0.0,
    holding_period: Literal["short", "long"] = "short",
) -> dict[str, float]:
    gross = max(0, quantity) * max(0.0, price)
    if side in ("BONUS", "RIGHT"):
        return {
            "gross_amount": round(gross, 2),
            "brokerage_rate": 0.0,
            "brokerage_fee": 0.0,
            "sebon_fee": 0.0,
            "dp_charge": 0.0,
            "capital_gains_tax": 0.0,
            "total_charges": 0.0,
            "net_amount": round(gross if side == "RIGHT" else 0.0, 2),
        }

    rate = get_brokerage_rate(gross)
    brokerage = max(10.0, gross * rate) if gross > 0 else 0.0
    sebon = gross * SEBON_FEE_RATE
    dp = DP_CHARGE_NPR if gross > 0 else 0.0

    cgt = 0.0
    if side == "SELL" and wacc_for_sale > 0:
        gain = (gross - brokerage - sebon - dp) - (wacc_for_sale * quantity)
        if gain > 0:
            cgt = gain * (CGT_LONG_RATE if holding_period == "long" else CGT_SHORT_RATE)

    total = brokerage + sebon + dp + cgt
    net = gross + total if side == "BUY" else max(0.0, gross - total)
    return {
        "gross_amount": round(gross, 2),
        "brokerage_rate": rate,
        "brokerage_fee": round(brokerage, 2),
        "sebon_fee": round(sebon, 2),
        "dp_charge": round(dp, 2),
        "capital_gains_tax": round(cgt, 2),
        "total_charges": round(total, 2),
        "net_amount": round(net, 2),
    }


def compute_sma(closes: list[float], period: int) -> list[float]:
    if period <= 0 or len(closes) < period:
        return []
    return [round(sum(closes[i - period + 1 : i + 1]) / period, 2) for i in range(period - 1, len(closes))]


def compute_rsi(closes: list[float], period: int = 14) -> float:
    if len(closes) <= period:
        return 50.0
    gains = 0.0
    losses = 0.0
    for i in range(1, period + 1):
        diff = closes[i] - closes[i - 1]
        if diff >= 0:
            gains += diff
        else:
            losses -= diff
    avg_gain = gains / period
    avg_loss = losses / period
    for i in range(period + 1, len(closes)):
        diff = closes[i] - closes[i - 1]
        avg_gain = (avg_gain * (period - 1) + max(diff, 0.0)) / period
        avg_loss = (avg_loss * (period - 1) + max(-diff, 0.0)) / period
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return round(100.0 - (100.0 / (1.0 + rs)), 2)
