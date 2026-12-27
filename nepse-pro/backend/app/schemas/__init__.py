from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=24)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserOut(BaseModel):
    id: str
    full_name: str
    email: EmailStr
    role: str
    is_verified: bool


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class IndexItem(BaseModel):
    code: str
    name: str
    value: float
    change_abs: float
    change_pct: float
    turnover_npr: float
    data_tag: Literal["LIVE", "DELAYED", "HISTORICAL", "SIMULATED"]


class MarketSnapshotResponse(BaseModel):
    provider: str
    data_tag: Literal["LIVE", "DELAYED", "HISTORICAL", "SIMULATED"]
    as_of: datetime
    notice: str
    indices: list[IndexItem]


class FeePreviewRequest(BaseModel):
    side: Literal["BUY", "SELL", "BONUS", "RIGHT"]
    quantity: int = Field(gt=0)
    price: float = Field(ge=0)
    wacc_for_sale: float = Field(default=0, ge=0)
    holding_period: Literal["short", "long"] = "short"


class FeePreviewResponse(BaseModel):
    gross_amount: float
    brokerage_rate: float
    brokerage_fee: float
    sebon_fee: float
    dp_charge: float
    capital_gains_tax: float
    total_charges: float
    net_amount: float
