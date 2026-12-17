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
    payment_method: str | None = None
    payment_ref: str | None = None
    has_proof: bool = False
    claimed_by: str | None = None


class Me(BaseModel):
    id: int
    email: str
    # Rol admin (B4): la web muestra la pestaña Admin solo si viene en true.
    is_admin: bool = False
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
    # Ciclo actual: cuándo empezó y cuántos días trae en total. Los días y los GB de cada
    # compra se SUMAN al plan activo, así que `plan` es el último plan comprado y
    # `days_total`/`traffic_gb` son el acumulado del ciclo que arrancó en `started_at`.
    started_at: str | None = None
    days_total: int | None = None
    days_left: int | None = None
    # Sin plan activo pero con historia: último plan que tuvo y cuándo terminó. Permite
    # distinguir "se venció" de "nunca tuvo plan" (la app lo ignora; la web lo muestra).
    expired_plan: str | None = None
    expired_at: str | None = None
    created_at: str | None = None
    last_login: str | None = None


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


class UsageDayOut(BaseModel):
    """Consumo de un día (UTC) del histórico de la web."""

    day: str  # YYYY-MM-DD
    bytes: int


class PasswordChangeRequestOut(BaseModel):
    sent: bool
    email: str
    expires_in_minutes: int


class PasswordChangeConfirmIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    code: str = Field(min_length=4, max_length=12)
    new_password: str = Field(min_length=8, max_length=128)


class PaymentAccountOut(BaseModel):
    id: int
    method: str
    label: str
    account_number: str
    holder_name: str | None = None
    instructions: str | None = None


class AdminWhatsappOut(BaseModel):
    id: int
    name: str
    phone: str


class PaymentOptionsOut(BaseModel):
    proof_method_enabled: bool = True
    whatsapp_method_enabled: bool = True
    accounts: list[PaymentAccountOut]
    whatsapp_admins: list[AdminWhatsappOut]
