import json
from typing import Any
import redis.asyncio as aioredis

from app.config import settings


class CacheService:
    """Thin Redis cache wrapper that degrades cleanly when Redis is unavailable."""

    def __init__(self) -> None:
        self._client: aioredis.Redis | None = None

    async def get_json(self, key: str) -> Any | None:
        try:
            if self._client is None:
                self._client = aioredis.from_url(settings.redis_url, decode_responses=True)
            raw = await self._client.get(key)
            return json.loads(raw) if raw else None
        except Exception:
            return None

    async def set_json(self, key: str, value: Any, ttl_seconds: int = 30) -> None:
        try:
            if self._client is None:
                self._client = aioredis.from_url(settings.redis_url, decode_responses=True)
            await self._client.set(key, json.dumps(value), ex=ttl_seconds)
        except Exception:
            return


cache_service = CacheService()
