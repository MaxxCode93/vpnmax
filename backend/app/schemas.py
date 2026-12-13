from pydantic import BaseModel, EmailStr, Field


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class TokenPair(BaseModel):
    access: str
    refresh: str


class Me(BaseModel):
    id: int
    email: str
    plan: str | None = None
    expires_at: str | None = None
    traffic_gb: int | None = None
    max_devices: int | None = None


class PlanOut(BaseModel):
    id: int
    name: str
    days: int
    traffic_gb: int
    max_devices: int
    price_cents: int
