"""FastAPI router exposing Technical All-Stock, Custom, and Chart-Based scanner endpoints."""

from __future__ import annotations

import time
import uuid
from datetime import datetime, timezone
from typing import Any

import pandas as pd
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.scanner.engine import (
    ALLOWED_FUNCTIONS,
    IndicatorCache,
    compile_formula_to_ast,
    evaluate_ast,
)
from app.scanner.mdp_adapter import MDPAdapter

router = APIRouter(prefix="/api/v1/scanner", tags=["NEPSE KING Scanner"])
mdp = MDPAdapter()
cache = IndicatorCache()

_strategies: dict[str, dict[str, Any]] = {}
_schedules: dict[str, dict[str, Any]] = {}
_history: list[dict[str, Any]] = []


class ScanRequest(BaseModel):
    name: str = Field(default="Custom Scan", max_length=120)
    formula: str = Field(min_length=1, max_length=1000)
    symbols: list[str] = Field(default_factory=list)
    timeframe: str = Field(default="1D")
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=25, ge=1, le=100)


class StrategySaveRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    formula: str = Field(min_length=1, max_length=1000)
    timeframe: str = Field(default="1D")
    category: str = Field(default="custom")


class ScheduleRequest(BaseModel):
    strategy_id: str
    cadence: str = Field(default="eod_daily")
    channel: str = Field(default="in_app")


@router.get("/meta")
async def scanner_meta() -> dict[str, Any]:
    return {
        "brand": "NEPSE KING",
        "mdp_configured": mdp.is_configured,
        "data_status": "LIVE" if mdp.is_configured else "UNAVAILABLE",
        "allowed_functions": sorted(ALLOWED_FUNCTIONS),
        "supported_timeframes": ["1D", "1W", "1M"],
        "intraday_notice": "Intraday timeframes (1m–1h) require authorized MDP intraday data.",
    }


async def _execute_scan(req: ScanRequest, scanner_type: str) -> dict[str, Any]:
    started = time.perf_counter()
    try:
        ast = compile_formula_to_ast(req.formula)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    results: list[dict[str, Any]] = []
    status_counts: dict[str, int] = {}

    for sym in req.symbols:
        mdp_res = await mdp.fetch_ohlcv(sym, req.timeframe)
        status_counts[mdp_res.data_status] = status_counts.get(mdp_res.data_status, 0) + 1
        if not mdp_res.bars:
            continue
        df = pd.DataFrame(mdp_res.bars)
        val = evaluate_ast(ast, df, len(df) - 1, sym, req.timeframe, cache)
        if val is not None and val != 0:
            results.append({
                "symbol": sym.upper(),
                "data_status": mdp_res.data_status,
                "as_of": mdp_res.as_of,
                "close": float(df["close"].iloc[-1]),
            })

    duration_ms = round((time.perf_counter() - started) * 1000, 2)
    data_status = "LIVE" if mdp.is_configured else "UNAVAILABLE"
    record = {
        "run_id": f"run-{uuid.uuid4().hex[:10]}",
        "scanner_type": scanner_type,
        "name": req.name,
        "formula": req.formula,
        "timeframe": req.timeframe,
        "matched_count": len(results),
        "universe_count": len(req.symbols),
        "duration_ms": duration_ms,
        "data_status": data_status,
        "executed_at": datetime.now(timezone.utc).isoformat(),
    }
    _history.insert(0, record)
    del _history[50:]

    start_idx = (req.page - 1) * req.page_size
    paged = results[start_idx : start_idx + req.page_size]
    return {
        **record,
        "ast": ast,
        "status_breakdown": status_counts,
        "page": req.page,
        "page_size": req.page_size,
        "results": paged,
        "notice": (
            "Authorized MDP feed active."
            if mdp.is_configured
            else "MDP not configured — no synthetic prices fabricated."
        ),
    }


@router.post("/all-stock")
async def run_all_stock(req: ScanRequest) -> dict[str, Any]:
    return await _execute_scan(req, "all_stock")


@router.post("/custom")
async def run_custom(req: ScanRequest) -> dict[str, Any]:
    return await _execute_scan(req, "custom")


@router.post("/chart")
async def run_chart(req: ScanRequest) -> dict[str, Any]:
    return await _execute_scan(req, "chart")


@router.get("/strategies")
async def list_strategies() -> dict[str, Any]:
    return {"items": list(_strategies.values())}


@router.post("/strategies")
async def save_strategy(req: StrategySaveRequest) -> dict[str, Any]:
    try:
        ast = compile_formula_to_ast(req.formula)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    sid = f"st-{uuid.uuid4().hex[:8]}"
    item = {
        "id": sid,
        "name": req.name,
        "formula": req.formula,
        "timeframe": req.timeframe,
        "category": req.category,
        "ast": ast,
        "share_token": uuid.uuid4().hex[:12],
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    _strategies[sid] = item
    return {"item": item}


@router.post("/strategies/{strategy_id}/duplicate")
async def duplicate_strategy(strategy_id: str) -> dict[str, Any]:
    orig = _strategies.get(strategy_id)
    if not orig:
        raise HTTPException(status_code=404, detail="Strategy not found")
    new_id = f"st-{uuid.uuid4().hex[:8]}"
    copy = {**orig, "id": new_id, "name": f"{orig['name']} (Copy)", "share_token": uuid.uuid4().hex[:12]}
    _strategies[new_id] = copy
    return {"item": copy}


@router.delete("/strategies/{strategy_id}")
async def delete_strategy(strategy_id: str) -> dict[str, Any]:
    if strategy_id not in _strategies:
        raise HTTPException(status_code=404, detail="Strategy not found")
    del _strategies[strategy_id]
    return {"ok": True}


@router.get("/schedules")
async def list_schedules() -> dict[str, Any]:
    return {"items": list(_schedules.values())}


@router.post("/schedules")
async def create_schedule(req: ScheduleRequest) -> dict[str, Any]:
    if req.strategy_id not in _strategies:
        raise HTTPException(status_code=404, detail="Strategy not found")
    job_id = f"sch-{uuid.uuid4().hex[:8]}"
    job = {
        "id": job_id,
        "strategy_id": req.strategy_id,
        "cadence": req.cadence,
        "channel": req.channel,
        "active": True,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    _schedules[job_id] = job
    return {"item": job}


@router.get("/history")
async def get_history() -> dict[str, Any]:
    return {"items": _history}
