from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import Base, engine
from app.routers import (
    adapter,
    admin_router,
    analytics_router,
    auth_router,
    market_router,
    signals_router,
)
from app.scanner.router import router as scanner_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="NEPSE PRO API",
    version="1.0.0",
    description="Nepal Stock Market Intelligence, Analytics, and Portfolio Backend API.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth_router)
app.include_router(market_router)
app.include_router(analytics_router)
app.include_router(signals_router)
app.include_router(admin_router)
app.include_router(scanner_router)


@app.get("/")
def home() -> dict:
    return {
        "app": settings.app_name,
        "status": "running",
    }


@app.get("/api/v1/market")
def api_market() -> dict:
    if not settings.licensed_feed_configured:
        return {
            "market": "NEPSE",
            "data_status": "not_connected",
            "message": "Connect an authorized market data provider",
        }
    return {
        "market": "NEPSE",
        "data_status": "configured",
        "provider": adapter.provider_name,
    }


@app.get("/api/v1/stock/{symbol}")
def api_stock(symbol: str) -> dict:
    clean_symbol = symbol.strip().upper()
    if not settings.licensed_feed_configured:
        return {
            "symbol": clean_symbol,
            "data_status": "not_connected",
        }
    return {
        "symbol": clean_symbol,
        "data_status": "configured",
        "provider": adapter.provider_name,
    }


@app.get("/api/v1/health")
def api_health() -> dict:
    return {"status": "healthy"}


@app.get("/health")
async def health() -> dict:
    return {
        "status": "ok",
        "service": settings.app_name,
        "provider": await adapter.get_health(),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.websocket("/ws/market")
async def market_stream(ws: WebSocket) -> None:
    await ws.accept()
    try:
        await ws.send_json(
            {
                "type": "snapshot",
                "data_tag": adapter.data_tag,
                "indices": await adapter.get_indices(),
            }
        )
        while True:
            _ = await ws.receive_text()
            await ws.send_json({"type": "heartbeat", "ts": datetime.now(timezone.utc).isoformat()})
    except WebSocketDisconnect:
        return
