"""NEPSE PRO FastAPI Production Backend Starter Blueprint.

Run separately via Docker Compose with PostgreSQL and Redis.
Configure licensed data provider credentials exclusively via environment variables.
"""

from abc import ABC, abstractmethod
import os
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

app = FastAPI(title="NEPSE PRO API", version="1.0.0")


class MarketSnapshot(BaseModel):
    provider: str
    data_tag: str
    as_of: datetime
    indices: list[dict[str, Any]]
    notice: str


class MarketDataProvider(ABC):
    @abstractmethod
    async def fetch_indices(self) -> list[dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    async def provider_health(self) -> dict[str, Any]:
        raise NotImplementedError


class SimulatedMarketAdapter(MarketDataProvider):
    """Fallback adapter used when no licensed NEPSE API credentials are set."""

    async def fetch_indices(self) -> list[dict[str, Any]]:
        return [
            {"code": "NEPSE", "value": 2684.42, "change_pct": 0.91, "data_tag": "SIMULATED"},
            {"code": "SENSITIVE", "value": 472.16, "change_pct": 0.82, "data_tag": "SIMULATED"},
            {"code": "FLOAT", "value": 184.95, "change_pct": -0.34, "data_tag": "SIMULATED"},
        ]

    async def provider_health(self) -> dict[str, Any]:
        return {
            "provider": "SimulatedMarketAdapter",
            "mode": "simulated",
            "licensed_configured": bool(os.getenv("NEPSE_DATA_PROVIDER_API_KEY")),
        }


adapter: MarketDataProvider = SimulatedMarketAdapter()


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "adapter": await adapter.provider_health(),
    }


@app.get("/v1/market/indices", response_model=MarketSnapshot)
async def get_indices() -> MarketSnapshot:
    return MarketSnapshot(
        provider="SimulatedMarketAdapter",
        data_tag="SIMULATED",
        as_of=datetime.now(timezone.utc),
        indices=await adapter.fetch_indices(),
        notice="Research fixture data only. Connect a licensed NEPSE feed for live prices.",
    )


@app.websocket("/ws/market")
async def market_ws(ws: WebSocket) -> None:
    await ws.accept()
    try:
        payload = {
            "type": "snapshot",
            "data_tag": "SIMULATED",
            "indices": await adapter.fetch_indices(),
        }
        await ws.send_json(payload)
        while True:
            _ = await ws.receive_text()
            await ws.send_json({"type": "ack", "ts": datetime.now(timezone.utc).isoformat()})
    except WebSocketDisconnect:
        return
