from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.analytics import calculate_nepse_fees
from app.db import get_db
from app.market_data import build_market_adapter
from app.models import AuditLog, Role, User
from app.schemas import (
    FeePreviewRequest,
    FeePreviewResponse,
    LoginRequest,
    MarketSnapshotResponse,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from app.security import create_access_token, hash_password, require_role, verify_password
from app.signals import evaluate_research_signal

adapter = build_market_adapter()

auth_router = APIRouter(prefix="/v1/auth", tags=["auth"])
market_router = APIRouter(prefix="/v1/market", tags=["market"])
analytics_router = APIRouter(prefix="/v1/analytics", tags=["analytics"])
signals_router = APIRouter(prefix="/v1/signals", tags=["signals"])
admin_router = APIRouter(prefix="/v1/admin", tags=["admin"])


def _ensure_roles(db: Session) -> dict[str, Role]:
    roles: dict[str, Role] = {}
    for name in ("investor", "analyst", "admin"):
        row = db.scalar(select(Role).where(Role.name == name))
        if not row:
            row = Role(name=name, description=f"{name.title()} access tier")
            db.add(row)
            db.flush()
        roles[name] = row
    return roles


@auth_router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered.")

    roles = _ensure_roles(db)
    is_first = db.scalar(select(User.id)) is None
    role = roles["admin"] if is_first else roles["investor"]

    user = User(
        id=str(uuid.uuid4()),
        email=payload.email.lower(),
        phone=payload.phone,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role_id=role.id,
        is_verified=False,
    )
    db.add(user)
    db.add(AuditLog(actor_id=user.id, actor_label=user.email, action="auth.register", resource=user.id, outcome="Allowed"))
    db.commit()

    token = create_access_token(user.id, user.email, role.name)
    return TokenResponse(
        access_token=token,
        user=UserOut(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            role=role.name,
            is_verified=user.is_verified,
        ),
    )


@auth_router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        db.add(AuditLog(actor_label=payload.email.lower(), action="auth.login", resource="session", outcome="Denied"))
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password.")

    role = db.get(Role, user.role_id)
    role_name = role.name if role else "investor"
    db.add(AuditLog(actor_id=user.id, actor_label=user.email, action="auth.login", resource=user.id, outcome="Allowed"))
    db.commit()

    token = create_access_token(user.id, user.email, role_name)
    return TokenResponse(
        access_token=token,
        user=UserOut(
            id=user.id,
            full_name=user.full_name,
            email=user.email,
            role=role_name,
            is_verified=user.is_verified,
        ),
    )


@market_router.get("/snapshot", response_model=MarketSnapshotResponse)
async def market_snapshot() -> MarketSnapshotResponse:
    indices = await adapter.get_indices()
    return MarketSnapshotResponse(
        provider=adapter.provider_name,
        data_tag=adapter.data_tag,  # type: ignore[arg-type]
        as_of=datetime.now(timezone.utc),
        notice="Simulated research fixture unless licensed NEPSE feed credentials are configured.",
        indices=indices,  # type: ignore[arg-type]
    )


@analytics_router.post("/fees", response_model=FeePreviewResponse)
def preview_fees(payload: FeePreviewRequest) -> FeePreviewResponse:
    result = calculate_nepse_fees(
        side=payload.side,
        quantity=payload.quantity,
        price=payload.price,
        wacc_for_sale=payload.wacc_for_sale,
        holding_period=payload.holding_period,
    )
    return FeePreviewResponse(**result)


@signals_router.post("/evaluate")
def evaluate_signal(symbol: str, closes: list[float]) -> dict:
    return evaluate_research_signal(symbol, closes)


@admin_router.get("/audit-logs")
def list_audit_logs(
    claims: dict = Depends(require_role("admin")),
    db: Session = Depends(get_db),
) -> dict:
    logs = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(50)).all()
    return {
        "requested_by": claims.get("email"),
        "count": len(logs),
        "items": [
            {
                "id": log.id,
                "actor": log.actor_label,
                "action": log.action,
                "resource": log.resource,
                "outcome": log.outcome,
            }
            for log in logs
        ],
    }
