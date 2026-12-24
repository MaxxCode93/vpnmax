from datetime import date, datetime

from sqlalchemy import BigInteger, Boolean, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    email: Mapped[str] = mapped_column(String(190), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Rol admin (WD11): solo estas cuentas ven y usan el módulo admin de la web.
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    last_login: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    devices: Mapped[list["Device"]] = relationship(back_populates="user")


class Plan(Base):
    __tablename__ = "plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(80))
    days: Mapped[int] = mapped_column(Integer, default=30)
    traffic_gb: Mapped[int] = mapped_column(Integer, default=0)  # 0 = sin límite
    max_devices: Mapped[int] = mapped_column(Integer, default=1)
    price_cup: Mapped[int] = mapped_column(Integer, default=0)  # pesos cubanos, entero
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class Subscription(Base):
    __tablename__ = "subscriptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("plans.id"))
    starts_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # Acumulados: al comprar otro plan se SUMAN GB y días al que ya está activo.
    traffic_gb: Mapped[int] = mapped_column(Integer, default=0)
    traffic_used_bytes: Mapped[int] = mapped_column(BigInteger, default=0)
    # Plan ilimitado: ni cuota ni vencimiento. Se da a mano desde el panel.
    unlimited: Mapped[bool] = mapped_column(Boolean, default=False)

    @property
    def quota_bytes(self) -> int:
        return self.traffic_gb * 1024**3

    @property
    def remaining_bytes(self) -> int:
        if self.unlimited:
            return 10**15  # centinela: siempre queda saldo
        return max(0, self.quota_bytes - self.traffic_used_bytes)


class Device(Base):
    __tablename__ = "devices"
    __table_args__ = (UniqueConstraint("user_id", "name", name="uq_device_user_name"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    platform: Mapped[str] = mapped_column(String(40), default="android")
    vpn_ip: Mapped[str | None] = mapped_column(String(45), nullable=True)
    cert_serial: Mapped[str | None] = mapped_column(String(80), nullable=True)
    # AmneziaWG: clave propia del dispositivo e IP fija en el túnel
    wg_private_key: Mapped[str | None] = mapped_column(String(90), nullable=True)
    wg_public_key: Mapped[str | None] = mapped_column(String(90), nullable=True)
    wg_ip: Mapped[str | None] = mapped_column(String(20), nullable=True)
    # IKEv2: credenciales EAP propias del dispositivo (strongSwan las necesita en claro)
    ikev2_user: Mapped[str | None] = mapped_column(String(40), nullable=True)
    ikev2_password: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    user: Mapped[User] = relationship(back_populates="devices")


class PurchaseRequest(Base):
    """Solicitud de compra hecha desde la app; un admin la aprueba o rechaza a mano."""

    __tablename__ = "purchase_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    plan_id: Mapped[int] = mapped_column(ForeignKey("plans.id"))
    # Copia del plan al pedir: si luego cambian el precio, la solicitud no se altera.
    plan_name: Mapped[str] = mapped_column(String(80))
    price_cup: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(12), default="pending", index=True)
    contact: Mapped[str | None] = mapped_column(String(120), nullable=True)
    user_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    admin_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    payment_method: Mapped[str | None] = mapped_column(String(24), nullable=True)
    payment_ref: Mapped[str | None] = mapped_column(String(120), nullable=True)
    proof_filename: Mapped[str | None] = mapped_column(String(120), nullable=True)
    claimed_by: Mapped[str | None] = mapped_column(String(190), nullable=True)
    claimed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    resolved_by: Mapped[str | None] = mapped_column(String(60), nullable=True)

    user: Mapped[User] = relationship()


class AuditLog(Base):
    """Registro de lo que se hace desde el panel (quién, qué y sobre quién)."""

    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    actor: Mapped[str] = mapped_column(String(60))
    action: Mapped[str] = mapped_column(String(40))
    target: Mapped[str] = mapped_column(String(190), default="")
    detail: Mapped[str] = mapped_column(String(400), default="")


class UsageDaily(Base):
    """Consumo agregado por día (UTC) de un usuario: base del histórico de la web.

    Se alimenta en /connection/usage (AmneziaWG y WireGuard). El total acumulado del
    ciclo sigue viviendo en Subscription.traffic_used_bytes; esto es solo el detalle diario.
    """

    __tablename__ = "usage_daily"
    __table_args__ = (UniqueConstraint("user_id", "day", name="uq_usage_daily_user_day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    bytes: Mapped[int] = mapped_column(BigInteger, default=0)


class PasswordChangeCode(Base):
    """Código de verificación por correo para cambio de contraseña."""

    __tablename__ = "password_change_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PaymentAccount(Base):
    """Cuentas receptoras de pago configurables desde Admin (BANDEC, BPA, Saldo móvil)."""

    __tablename__ = "payment_accounts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    method: Mapped[str] = mapped_column(String(24), index=True)  # bandec | bpa | saldo_movil
    label: Mapped[str] = mapped_column(String(80))
    account_number: Mapped[str] = mapped_column(String(64))
    holder_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    instructions: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class AdminWhatsapp(Base):
    """Números de WhatsApp de admins para envío directo de comprobantes."""

    __tablename__ = "admin_whatsapp_contacts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(80))
    phone: Mapped[str] = mapped_column(String(32))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class EmailTemplate(Base):
    """Plantillas y configuración de envío de correos gestionables desde Admin."""

    __tablename__ = "email_templates"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    key: Mapped[str] = mapped_column(String(48), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(80))
    description: Mapped[str] = mapped_column(String(220))
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    send_html: Mapped[bool] = mapped_column(Boolean, default=True)
    subject: Mapped[str] = mapped_column(String(180))
    body_text: Mapped[str] = mapped_column(Text)
    placeholders: Mapped[str] = mapped_column(String(255), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class PaymentSettings(Base):
    """Habilita o deshabilita los 2 métodos de pago globales desde Admin."""

    __tablename__ = "payment_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    proof_method_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    whatsapp_method_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class SystemSettings(Base):
    """Control global de acceso (login, registro y modo mantenimiento)."""

    __tablename__ = "system_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    login_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    register_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    maintenance_mode: Mapped[bool] = mapped_column(Boolean, default=False)
    turnstile_login_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    turnstile_register_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    maintenance_message: Mapped[str] = mapped_column(
        String(280),
        default="Estamos realizando mejoras en la plataforma. Volvemos pronto.",
    )
    latest_version_code: Mapped[int] = mapped_column(Integer, default=1)
    latest_version_name: Mapped[str] = mapped_column(String(32), default="0.1.0")
    min_supported_version_code: Mapped[int] = mapped_column(Integer, default=1)
    apk_download_url: Mapped[str] = mapped_column(
        String(500),
        default="https://github.com/MaxxCode93/vpnmax/releases/latest/download/vpnmax-release.apk",
    )
    release_notes: Mapped[str] = mapped_column(String(500), default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
