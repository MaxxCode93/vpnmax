"""Solicitudes de compra: el usuario elige un plan en la app y un admin la gestiona.

Flujo: pending → approved | rejected | cancelled.
- Una sola solicitud pendiente por usuario (evita duplicados y spam al admin).
- Aprobar aplica `subscriptions.grant` (suma GB y días si ya hay plan activo).
- Solo se resuelve una solicitud pendiente: aprobar dos veces no cobra dos veces.
"""
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import mailer
from .audit import log_action
from .config import settings
from .models import Plan, PurchaseRequest, Subscription, User
from .subscriptions import grant

PENDING, APPROVED, REJECTED, CANCELLED = "pending", "approved", "rejected", "cancelled"
CLAIM_TTL_MINUTES = 15
VALID_METHODS = {"bandec", "bpa", "saldo_movil"}


class PurchaseError(Exception):
    """Error de negocio con mensaje apto para mostrar al usuario."""

    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message = message
        self.status = status


def clean(text: str | None, limit: int) -> str | None:
    text = " ".join((text or "").split())[:limit]
    return text or None


def pending_for(db: Session, user: User) -> PurchaseRequest | None:
    return db.scalar(
        select(PurchaseRequest)
        .where(PurchaseRequest.user_id == user.id, PurchaseRequest.status == PENDING)
        .order_by(PurchaseRequest.id.desc())
    )


def create_request(
    db: Session,
    user: User,
    plan_id: int,
    contact: str | None,
    note: str | None,
    payment_method: str | None = None,
    payment_ref: str | None = None,
    proof_filename: str | None = None,
) -> PurchaseRequest:
    plan = db.get(Plan, plan_id)
    if plan is None or not plan.is_active:
        raise PurchaseError("Ese plan no está disponible", 404)
    if not user.is_active:
        raise PurchaseError("Cuenta suspendida", 403)
    if pending_for(db, user) is not None:
        raise PurchaseError("Ya tienes una solicitud pendiente. Espera a que se resuelva o cancélala.", 409)

    method_clean = (payment_method or "").strip().lower() or None
    if method_clean is not None and method_clean not in VALID_METHODS:
        raise PurchaseError("Método de pago no válido", 400)
    req = PurchaseRequest(
        user_id=user.id,
        plan_id=plan.id,
        plan_name=plan.name,
        price_cup=plan.price_cup,
        contact=clean(contact, 120),
        user_note=clean(note, 300),
        payment_method=method_clean,
        payment_ref=clean(payment_ref, 120),
        proof_filename=proof_filename,
    )
    db.add(req)
    log_action(db, "solicitud", user.email, f"{plan.name} · {plan.price_cup} CUP", actor="usuario")
    db.commit()

    mailer.purchase_received(user.email, plan.name, plan.price_cup)
    notify = settings().admin_notify_email.strip()
    if notify:
        mailer.admin_new_request(notify, user.email, plan.name, plan.price_cup, req.contact, req.user_note)
    return req


def cancel_request(db: Session, user: User, request_id: int) -> PurchaseRequest:
    req = db.get(PurchaseRequest, request_id)
    if req is None or req.user_id != user.id:
        raise PurchaseError("Solicitud no encontrada", 404)
    if req.status != PENDING:
        raise PurchaseError("Esa solicitud ya fue resuelta", 409)
    req.status = CANCELLED
    req.resolved_at = datetime.utcnow()
    req.resolved_by = "usuario"
    log_action(db, "cancelada", user.email, req.plan_name, actor="usuario")
    db.commit()
    return req




def _claim_active(req: PurchaseRequest, now: datetime) -> bool:
    if not req.claimed_by or not req.claimed_at:
        return False
    return req.claimed_at > now - timedelta(minutes=CLAIM_TTL_MINUTES)


def claim_request(db: Session, request_id: int, actor: str) -> PurchaseRequest:
    now = datetime.utcnow()
    req = db.scalar(select(PurchaseRequest).where(PurchaseRequest.id == request_id).with_for_update())
    if req is None:
        raise PurchaseError("Solicitud inexistente", 404)
    if req.status != PENDING:
        raise PurchaseError("Esa solicitud ya fue resuelta", 409)
    if _claim_active(req, now) and req.claimed_by != actor:
        raise PurchaseError(f"Esta solicitud ya está siendo atendida por {req.claimed_by}", 409)
    req.claimed_by = actor
    req.claimed_at = now
    db.commit()
    return req


def release_request(db: Session, request_id: int, actor: str) -> PurchaseRequest:
    req = db.scalar(select(PurchaseRequest).where(PurchaseRequest.id == request_id).with_for_update())
    if req is None:
        raise PurchaseError("Solicitud inexistente", 404)
    if req.status != PENDING:
        raise PurchaseError("Esa solicitud ya fue resuelta", 409)
    req.claimed_by = None
    req.claimed_at = None
    db.commit()
    return req

def approve(db: Session, request_id: int, stack: bool = True, actor: str = "admin") -> tuple[PurchaseRequest, Subscription]:
    req = db.scalar(select(PurchaseRequest).where(PurchaseRequest.id == request_id).with_for_update())
    if req is None:
        raise PurchaseError("Solicitud inexistente", 404)
    if req.status != PENDING:
        raise PurchaseError("Esa solicitud ya fue resuelta", 409)
    now = datetime.utcnow()
    if _claim_active(req, now) and req.claimed_by != actor:
        raise PurchaseError(f"Solicitud en revisión por {req.claimed_by}. Pídele que la libere o espera.", 409)
    user = db.get(User, req.user_id)
    plan = db.get(Plan, req.plan_id)
    if user is None or plan is None:
        raise PurchaseError("El usuario o el plan ya no existen", 404)

    if not stack:
        from .subscriptions import active_subscription
        current = active_subscription(db, user)
        if current is not None:
            current.is_active = False

    sub = grant(db, user, plan)  # confirma la transacción (incluye el cambio de arriba)
    req.status = APPROVED
    req.resolved_at = datetime.utcnow()
    req.resolved_by = actor
    req.claimed_by = None
    req.claimed_at = None
    log_action(db, "aprobada", user.email, f"{req.plan_name} · {req.price_cup} CUP", actor=actor)
    db.commit()

    mailer.purchase_approved(user.email, req.plan_name, sub.expires_at.strftime("%Y-%m-%d %H:%M"), sub.traffic_gb)
    return req, sub


def reject(db: Session, request_id: int, reason: str | None, actor: str = "admin") -> PurchaseRequest:
    req = db.scalar(select(PurchaseRequest).where(PurchaseRequest.id == request_id).with_for_update())
    if req is None:
        raise PurchaseError("Solicitud inexistente", 404)
    if req.status != PENDING:
        raise PurchaseError("Esa solicitud ya fue resuelta", 409)
    now = datetime.utcnow()
    if _claim_active(req, now) and req.claimed_by != actor:
        raise PurchaseError(f"Solicitud en revisión por {req.claimed_by}. Pídele que la libere o espera.", 409)
    req.status = REJECTED
    req.admin_note = clean(reason, 300)
    req.resolved_at = datetime.utcnow()
    req.resolved_by = actor
    req.claimed_by = None
    req.claimed_at = None
    user = db.get(User, req.user_id)
    log_action(db, "rechazada", user.email if user else str(req.user_id), req.plan_name, actor=actor)
    db.commit()
    if user is not None:
        mailer.purchase_rejected(user.email, req.plan_name, req.admin_note)
    return req
