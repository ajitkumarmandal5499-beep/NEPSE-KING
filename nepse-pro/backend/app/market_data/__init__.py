from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any
import httpx

from app.config import settings


class MarketDataAdapter(ABC):
    provider_name: str
    data_tag: str

    @abstractmethod
    async def get_indices(self) -> list[dict[str, Any]]:
        raise NotImplementedError

    @abstractmethod
    async def get_health(self) -> dict[str, Any]:
        raise NotImplementedError


class SimulatedMarketAdapter(MarketDataAdapter):
    provider_name = "SimulatedMarketAdapter"
    data_tag = "SIMULATED"

    async def get_indices(self) -> list[dict[str, Any]]:
        return [
            {
                "code": "NEPSE",
                "name": "NEPSE Index",
                "value": 2684.42,
                "change_abs": 24.18,
                "change_pct": 0.91,
                "turnover_npr": 6_420_000_000.0,
                "data_tag": self.data_tag,
            },
            {
                "code": "SENSITIVE",
                "name": "Sensitive Index",
                "value": 472.16,
                "change_abs": 3.84,
                "change_pct": 0.82,
                "turnover_npr": 2_310_000_000.0,
                "data_tag": self.data_tag,
            },
            {
                "code": "FLOAT",
                "name": "Float Index",
                "value": 184.95,
                "change_abs": -0.64,
                "change_pct": -0.34,
                "turnover_npr": 1_940_000_000.0,
                "data_tag": self.data_tag,
            },
        ]

    async def get_health(self) -> dict[str, Any]:
        return {
            "provider": self.provider_name,
            "data_tag": self.data_tag,
            "status": "ok",
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }


class LicensedHttpMarketAdapter(MarketDataAdapter):
    """Connects to an authorized commercial NEPSE data feed via env-configured credentials."""

    provider_name = "LicensedCommercialAdapter"
    data_tag = "LIVE"

    def __init__(self, base_url: str, api_key: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key

    async def get_indices(self) -> list[dict[str, Any]]:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(
                f"{self.base_url}/indices",
                headers={"Authorization": f"Bearer {self.api_key}"},
            )
            resp.raise_for_status()
            payload = resp.json()
            return [
                {**item, "data_tag": item.get("data_tag", "LIVE")}
                for item in payload.get("indices", [])
            ]

    async def get_health(self) -> dict[str, Any]:
        return {
            "provider": self.provider_name,
            "data_tag": self.data_tag,
            "configured": True,
            "checked_at": datetime.now(timezone.utc).isoformat(),
        }


def build_market_adapter() -> MarketDataAdapter:
    if settings.licensed_feed_configured:
        return LicensedHttpMarketAdapter(
            settings.nepse_data_provider_url,
            settings.nepse_data_provider_api_key,
        )
    return SimulatedMarketAdapter()
