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
    used_gb: float | None = None
    remaining_gb: float | None = None
    unlimited: bool = False
    max_devices: int | None = None
    # Dispositivos activos (no revocados) de la cuenta: es lo que cuenta contra max_devices.
    devices_used: int | None = None


class PlanOut(BaseModel):
    id: int
    name: str
    days: int
    traffic_gb: int
    max_devices: int
    price_cup: int


class UsageIn(BaseModel):
    """Consumo de una sesión, tal como lo reporta OpenVPN al desconectar."""
    email: EmailStr
    rx_bytes: int = 0
    tx_bytes: int = 0
