"""Shared pandas/numpy Technical Indicator & Safe Rule AST Engine.

Used identically by:
1. Technical All-Stock Scanner
2. Custom Stock Scanner (visual builder + safe formula editor)
3. Chart-Based Scanner

Never uses eval() or exec().
"""

from __future__ import annotations

import json
import re
from typing import Any

import numpy as np
import pandas as pd

ALLOWED_FUNCTIONS = {
    "SMA", "EMA", "WMA", "VWMA", "HMA", "RSI", "MACD_LINE", "MACD_SIGNAL", "MACD_HIST",
    "STOCH_K", "STOCH_D", "BB_UPPER", "BB_MIDDLE", "BB_LOWER", "ATR", "ADX", "DI_PLUS",
    "DI_MINUS", "SUPERTREND", "SUPERTREND_DIR", "OBV", "VWAP", "CMF", "MFI", "VOL_SMA",
    "VOL_EMA", "RVOL", "CCI", "WILLR", "ROC", "MOM", "STDDEV", "HV",
}


class IndicatorCache:
    """In-memory cache with optional Redis client backing keyed by symbol:tf:indicator:params."""

    def __init__(self, redis_client: Any = None, ttl_seconds: int = 30) -> None:
        self._local: dict[str, list[float | None]] = {}
        self._redis = redis_client
        self._ttl = ttl_seconds

    @staticmethod
    def key(symbol: str, timeframe: str, indicator: str, period: int = 0) -> str:
        return f"scan:ind:{symbol.upper()}:{timeframe}:{indicator.upper()}:{period}"

    def get(self, key: str) -> list[float | None] | None:
        if self._redis is not None:
            try:
                raw = self._redis.get(key)
                if raw:
                    return json.loads(raw)
            except Exception:
                pass
        return self._local.get(key)

    def set(self, key: str, values: list[float | None]) -> None:
        self._local[key] = values
        if self._redis is not None:
            try:
                self._redis.setex(key, self._ttl, json.dumps(values))
            except Exception:
                pass


def _clean_series(s: pd.Series) -> list[float | None]:
    return [None if (v is None or pd.isna(v) or not np.isfinite(float(v))) else float(v) for v in s]


def compute_indicator(df: pd.DataFrame, indicator: str, period: int = 14) -> list[float | None]:
    """Compute a single requested indicator using pandas/numpy — zero wasted computation."""
    if df.empty:
        return []
    ind = indicator.upper()
    p = max(1, min(500, int(period or 14)))
    close = df["close"].astype(float)
    high = df["high"].astype(float)
    low = df["low"].astype(float)
    vol = df["volume"].astype(float)

    if ind in {"CLOSE", "LTP"}:
        return _clean_series(close)
    if ind == "OPEN":
        return _clean_series(df["open"].astype(float))
    if ind == "HIGH":
        return _clean_series(high)
    if ind == "LOW":
        return _clean_series(low)
    if ind == "VOLUME":
        return _clean_series(vol)
    if ind == "SMA":
        return _clean_series(close.rolling(p).mean())
    if ind == "EMA":
        return _clean_series(close.ewm(span=p, adjust=False, min_periods=p).mean())
    if ind == "WMA":
        weights = np.arange(1, p + 1, dtype=float)
        return _clean_series(close.rolling(p).apply(lambda x: float(np.dot(x, weights) / weights.sum()), raw=True))
    if ind == "VWMA":
        pv = (close * vol).rolling(p).sum()
        vs = vol.rolling(p).sum().replace(0, np.nan)
        return _clean_series((pv / vs).fillna(close))
    if ind == "RSI":
        delta = close.diff()
        gain = delta.clip(lower=0).ewm(alpha=1 / p, adjust=False, min_periods=p).mean()
        loss = (-delta.clip(upper=0)).ewm(alpha=1 / p, adjust=False, min_periods=p).mean()
        rs = gain / loss.replace(0, np.nan)
        rsi = 100 - (100 / (1 + rs))
        rsi = rsi.where(loss > 0, np.where(gain > 0, 100.0, 50.0))
        rsi.iloc[:p] = np.nan
        return _clean_series(rsi)
    if ind in {"MACD", "MACD_LINE", "MACD_SIGNAL", "MACD_HIST"}:
        ema12 = close.ewm(span=12, adjust=False, min_periods=12).mean()
        ema26 = close.ewm(span=26, adjust=False, min_periods=26).mean()
        line = ema12 - ema26
        sig = line.ewm(span=9, adjust=False, min_periods=9).mean()
        if ind in {"MACD", "MACD_LINE"}:
            return _clean_series(line)
        if ind == "MACD_SIGNAL":
            return _clean_series(sig)
        return _clean_series(line - sig)
    if ind in {"BB_UPPER", "BB_MIDDLE", "BB_LOWER"}:
        mid = close.rolling(p).mean()
        std = close.rolling(p).std(ddof=0)
        if ind == "BB_MIDDLE":
            return _clean_series(mid)
        return _clean_series(mid + 2 * std if ind == "BB_UPPER" else mid - 2 * std)
    if ind == "ATR":
        prev_c = close.shift(1)
        tr = pd.concat([(high - low), (high - prev_c).abs(), (low - prev_c).abs()], axis=1).max(axis=1)
        return _clean_series(tr.ewm(alpha=1 / p, adjust=False, min_periods=p).mean())
    if ind == "VOL_SMA":
        return _clean_series(vol.rolling(p).mean())
    if ind == "VOL_EMA":
        return _clean_series(vol.ewm(span=p, adjust=False, min_periods=p).mean())
    if ind in {"RVOL", "RELATIVE_VOLUME"}:
        v_sma = vol.rolling(p).mean().replace(0, np.nan)
        return _clean_series(vol / v_sma)
    if ind == "OBV":
        direction = np.sign(close.diff().fillna(0))
        return _clean_series((direction * vol).cumsum())
    if ind == "VWAP":
        tp = (high + low + close) / 3
        pv = (tp * vol).rolling(p).sum()
        vs = vol.rolling(p).sum().replace(0, np.nan)
        return _clean_series((pv / vs).fillna(close))
    if ind == "ROC":
        return _clean_series(((close - close.shift(p)) / close.shift(p).replace(0, np.nan)) * 100)
    if ind in {"MOM", "MOMENTUM"}:
        return _clean_series(close - close.shift(p))
    if ind == "STDDEV":
        return _clean_series(close.rolling(p).std(ddof=0))
    if ind == "HV":
        log_ret = np.log(close / close.shift(1).replace(0, np.nan))
        return _clean_series(log_ret.rolling(p).std(ddof=0) * np.sqrt(252) * 100)
    if ind == "PAT_BULL_ENGULFING":
        po, pc = df["open"].shift(1), close.shift(1)
        o = df["open"]
        hit = (pc < po) & (close > o) & (o <= pc) & (close >= po)
        return [1.0 if bool(x) else 0.0 for x in hit.fillna(False)]
    if ind == "PAT_DOJI":
        body = (close - df["open"]).abs()
        rng = (high - low).replace(0, 1e-6)
        return [1.0 if float(b / r) <= 0.12 else 0.0 for b, r in zip(body, rng)]
    return [None] * len(df)


_TOKEN_RE = re.compile(
    r"\s*(>=|<=|==|!=|&&|\|\||[()+\-*/><,=]|[0-9]+(?:\.[0-9]+)?|[A-Za-z_][A-Za-z0-9_]*)"
)


def tokenize_safe(expr: str) -> list[str]:
    pos = 0
    raw: list[str] = []
    while pos < len(expr):
        m = _TOKEN_RE.match(expr, pos)
        if not m:
            raise ValueError(f"Unexpected character near '{expr[pos:pos+10]}'")
        raw.append(m.group(1))
        pos = m.end()
    tokens: list[str] = []
    i = 0
    while i < len(raw):
        t = raw[i]
        nxt = raw[i + 1] if i + 1 < len(raw) else ""
        if t.lower() in {"crosses", "cross"} and nxt.lower() in {"above", "below"}:
            tokens.append("CROSS_ABOVE" if nxt.lower() == "above" else "CROSS_BELOW")
            i += 2
            continue
        if t == "&&":
            tokens.append("AND")
        elif t == "||":
            tokens.append("OR")
        elif t.upper() in {"AND", "OR", "NOT"}:
            tokens.append(t.upper())
        elif t == "=":
            tokens.append("==")
        else:
            tokens.append(t)
        i += 1
    return tokens


class _RuleParser:
    def __init__(self, tokens: list[str]) -> None:
        self.tokens = tokens
        self.pos = 0

    def peek(self) -> str:
        return self.tokens[self.pos] if self.pos < len(self.tokens) else ""

    def take(self) -> str:
        tok = self.peek()
        self.pos += 1
        return tok

    def parse(self) -> dict[str, Any]:
        node = self.parse_or()
        if self.peek():
            raise ValueError(f"Unexpected trailing token '{self.peek()}'")
        return node

    def parse_or(self) -> dict[str, Any]:
        left = self.parse_and()
        while self.peek() == "OR":
            self.take()
            left = {"kind": "bin", "op": "OR", "left": left, "right": self.parse_and()}
        return left

    def parse_and(self) -> dict[str, Any]:
        left = self.parse_not()
        while self.peek() == "AND":
            self.take()
            left = {"kind": "bin", "op": "AND", "left": left, "right": self.parse_not()}
        return left

    def parse_not(self) -> dict[str, Any]:
        if self.peek() == "NOT":
            self.take()
            return {"kind": "unary", "op": "NOT", "expr": self.parse_not()}
        return self.parse_cmp()

    def parse_cmp(self) -> dict[str, Any]:
        left = self.parse_primary()
        if self.peek() in {">", "<", ">=", "<=", "==", "!=", "CROSS_ABOVE", "CROSS_BELOW"}:
            op = self.take()
            return {"kind": "bin", "op": op, "left": left, "right": self.parse_primary()}
        return left

    def parse_primary(self) -> dict[str, Any]:
        tok = self.peek()
        if not tok:
            raise ValueError("Unexpected end of expression")
        if tok == "(":
            self.take()
            node = self.parse_or()
            if self.take() != ")":
                raise ValueError("Missing closing parenthesis ')'")
            return node
        if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?", tok):
            self.take()
            return {"kind": "num", "value": float(tok)}
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", tok):
            name = self.take().upper()
            if self.peek() == "(":
                if name not in ALLOWED_FUNCTIONS:
                    raise ValueError(f"Unsupported indicator function: {name}")
                self.take()
                period = 14
                if self.peek() != ")":
                    arg = self.take()
                    if not re.fullmatch(r"[0-9]+", arg):
                        raise ValueError(f"Invalid period '{arg}' for {name}")
                    period = max(1, min(500, int(arg)))
                if self.take() != ")":
                    raise ValueError(f"Missing ')' after {name}")
                return {"kind": "call", "name": name, "period": period}
            return {"kind": "var", "name": name}
        raise ValueError(f"Unexpected token '{tok}'")


def compile_formula_to_ast(expr: str) -> dict[str, Any]:
    cleaned = expr.strip()
    if not cleaned:
        raise ValueError("Formula cannot be empty.")
    return _RuleParser(tokenize_safe(cleaned)).parse()


def evaluate_ast(
    node: dict[str, Any],
    df: pd.DataFrame,
    idx: int,
    symbol: str = "UNKNOWN",
    timeframe: str = "1D",
    cache: IndicatorCache | None = None,
) -> float | None:
    kind = node["kind"]
    if kind == "num":
        return float(node["value"])
    if kind in {"var", "call"}:
        name = str(node["name"])
        period = int(node.get("period", 0))
        if cache is not None:
            ck = cache.key(symbol, timeframe, name, period)
            series = cache.get(ck)
            if series is None:
                series = compute_indicator(df, name, period or 14)
                cache.set(ck, series)
        else:
            series = compute_indicator(df, name, period or 14)
        return series[idx] if 0 <= idx < len(series) else None
    if kind == "unary" and node["op"] == "NOT":
        val = evaluate_ast(node["expr"], df, idx, symbol, timeframe, cache)
        return 1.0 if (val is None or val == 0) else 0.0
    if kind == "bin":
        op = node["op"]
        if op == "AND":
            l = evaluate_ast(node["left"], df, idx, symbol, timeframe, cache)
            r = evaluate_ast(node["right"], df, idx, symbol, timeframe, cache)
            return 1.0 if (l is not None and r is not None and l != 0 and r != 0) else 0.0
        if op == "OR":
            l = evaluate_ast(node["left"], df, idx, symbol, timeframe, cache)
            r = evaluate_ast(node["right"], df, idx, symbol, timeframe, cache)
            return 1.0 if ((l is not None and l != 0) or (r is not None and r != 0)) else 0.0
        if op in {"CROSS_ABOVE", "CROSS_BELOW"}:
            if idx < 1:
                return 0.0
            ln = evaluate_ast(node["left"], df, idx, symbol, timeframe, cache)
            rn = evaluate_ast(node["right"], df, idx, symbol, timeframe, cache)
            lp = evaluate_ast(node["left"], df, idx - 1, symbol, timeframe, cache)
            rp = evaluate_ast(node["right"], df, idx - 1, symbol, timeframe, cache)
            if None in {ln, rn, lp, rp}:
                return 0.0
            return 1.0 if (lp <= rp and ln > rn if op == "CROSS_ABOVE" else lp >= rp and ln < rn) else 0.0  # type: ignore[operator]
        l = evaluate_ast(node["left"], df, idx, symbol, timeframe, cache)
        r = evaluate_ast(node["right"], df, idx, symbol, timeframe, cache)
        if l is None or r is None:
            return None
        if op == ">":
            return 1.0 if l > r else 0.0
        if op == "<":
            return 1.0 if l < r else 0.0
        if op == ">=":
            return 1.0 if l >= r else 0.0
        if op == "<=":
            return 1.0 if l <= r else 0.0
        if op == "==":
            return 1.0 if abs(l - r) < 1e-6 else 0.0
        if op == "!=":
            return 1.0 if abs(l - r) >= 1e-6 else 0.0
    return None
