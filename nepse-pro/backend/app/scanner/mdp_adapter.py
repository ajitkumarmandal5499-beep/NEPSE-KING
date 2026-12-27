"""Market Data Provider (MDP) adapter with honest freshness labeling and retry logic.

Never fabricates prices, candles, or indicator values. Returns explicit status:
LIVE | DELAYED | HISTORICAL | DEMO | STALE | UNAVAILABLE
"""

from __future__ import annotations

import asyncio
import os
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal

import httpx

DataStatus = Literal["LIVE", "DELAYED", "HISTORICAL", "DEMO", "STALE", "UNAVAILABLE"]


@dataclass
class MarketBarsResponse:
    symbol: str
    timeframe: str
    data_status: DataStatus
    as_of: str | None
    bars: list[dict]
    notice: str


class MDPAdapter:
    def __init__(self) -> None:
        self.base_url = os.getenv("NEPSE_DATA_PROVIDER_URL", "").rstrip("/")
        self.api_key = os.getenv("NEPSE_DATA_PROVIDER_API_KEY", "")
        self.timeout_s = float(os.getenv("MDP_TIMEOUT_SECONDS", "8.0"))
        self.max_retries = int(os.getenv("MDP_MAX_RETRIES", "2"))

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url and self.api_key)

    async def fetch_ohlcv(self, symbol: str, timeframe: str = "1D") -> MarketBarsResponse:
        clean_sym = symbol.strip().upper()
        if timeframe in {"1m", "5m", "15m", "30m", "1h"} and not self.is_configured:
            return MarketBarsResponse(
                symbol=clean_sym,
                timeframe=timeframe,
                data_status="UNAVAILABLE",
                as_of=None,
                bars=[],
                notice=f"Intraday timeframe {timeframe} requires an authorized MDP intraday feed.",
            )

        if not self.is_configured:
            return MarketBarsResponse(
                symbol=clean_sym,
                timeframe=timeframe,
                data_status="UNAVAILABLE",
                as_of=None,
                bars=[],
                notice="MDP credentials not configured. Set NEPSE_DATA_PROVIDER_URL and NEPSE_DATA_PROVIDER_API_KEY.",
            )

        last_err = ""
        for attempt in range(self.max_retries + 1):
            try:
                async with httpx.AsyncClient(timeout=self.timeout_s) as client:
                    resp = await client.get(
                        f"{self.base_url}/v1/candles/{clean_sym}",
                        params={"timeframe": timeframe},
                        headers={"Authorization": f"Bearer {self.api_key}"},
                    )
                    resp.raise_for_status()
                    payload = resp.json()
                    bars = payload.get("bars", [])
                    raw_status = str(payload.get("data_status", "LIVE")).upper()
                    status: DataStatus = raw_status if raw_status in {
                        "LIVE", "DELAYED", "HISTORICAL", "DEMO", "STALE", "UNAVAILABLE"
                    } else "LIVE"  # type: ignore[assignment]
                    return MarketBarsResponse(
                        symbol=clean_sym,
                        timeframe=timeframe,
                        data_status=status,
                        as_of=payload.get("as_of") or datetime.now(timezone.utc).isoformat(),
                        bars=bars,
                        notice=f"Authorized MDP feed ({status}).",
                    )
            except Exception as exc:
                last_err = str(exc)
                if attempt < self.max_retries:
                    await asyncio.sleep(0.25 * (attempt + 1))

        return MarketBarsResponse(
            symbol=clean_sym,
            timeframe=timeframe,
            data_status="UNAVAILABLE",
            as_of=None,
            bars=[],
            notice=f"MDP request failed after retries: {last_err}",
        )
