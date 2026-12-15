from pydantic import BaseModel, EmailStr, Field


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class TokenPair(BaseModel):
    access: str
    refresh: str


class PurchaseIn(BaseModel):
    plan_id: int
    # Cómo prefiere que le escriban (teléfono, Telegram…). Opcional: por defecto se responde al correo.
    contact: str | None = Field(default=None, max_length=120)
    note: str | None = Field(default=None, max_length=300)


class PurchaseOut(BaseModel):
    id: int
    plan_id: int
    plan: str
    price_cup: int
    status: str  # pending | approved | rejected | cancelled
    created_at: str
    resolved_at: str | None = None
    admin_note: str | None = None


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
    # Solicitud de compra en espera de un admin (la app muestra "pendiente de aprobación").
    pending_purchase: PurchaseOut | None = None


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
