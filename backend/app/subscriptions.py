"""Reglas de suscripción de VPN Max.

Reglas acordadas con el usuario (2026-12-13):
- El pago es manual y el alta la hace el admin (hoy desde este CLI).
- Al comprar otro plan **no** se crea otra suscripción: se SUMAN los GB y los
  días al plan que ya está activo (si lo hay). Si no hay plan activo o está
  vencido, se crea uno nuevo con los días del plan.
- Cuando vence, el admin lo renueva a mano si el usuario quiere.
"""
from datetime import datetime, timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .models import Plan, Subscription, User


def active_subscription(db: Session, user: User) -> Subscription | None:
    """La suscripción más lejana que no ha vencido y sigue activa."""
    return db.scalar(
        select(Subscription)
        .where(
            Subscription.user_id == user.id,
            Subscription.is_active.is_(True),
            or_(
                Subscription.unlimited.is_(True),
                Subscription.expires_at > datetime.utcnow(),
            ),
        )
        .order_by(Subscription.expires_at.desc())
    )


def grant(db: Session, user: User, plan: Plan) -> Subscription:
    """Activa o acumula un plan. Devuelve la suscripción resultante."""
    sub = active_subscription(db, user)
    now = datetime.utcnow()

    if sub is not None:
        sub.traffic_gb += plan.traffic_gb
        sub.expires_at = sub.expires_at + timedelta(days=plan.days)
        sub.plan_id = plan.id
    else:
        sub = Subscription(
            user_id=user.id,
            plan_id=plan.id,
            starts_at=now,
            expires_at=now + timedelta(days=plan.days),
            traffic_gb=plan.traffic_gb,
        )
        db.add(sub)

    db.commit()
    return sub


def extend(db: Session, user: User, days: int) -> Subscription:
    """Añade días sin tocar el tráfico (renovación manual a favor del usuario)."""
    sub = active_subscription(db, user)
    now = datetime.utcnow()
    if sub is None:
        latest = db.scalar(
            select(Subscription)
            .where(Subscription.user_id == user.id)
            .order_by(Subscription.expires_at.desc())
        )
        if latest is None:
            raise ValueError("El usuario no tiene ninguna suscripción")
        latest.is_active = True
        latest.expires_at = now + timedelta(days=days)
        latest.starts_at = now
        db.commit()
        return latest

    sub.expires_at = sub.expires_at + timedelta(days=days)
    db.commit()
    return sub


def cut(db: Session, user: User) -> Subscription | None:
    """Corta el acceso sin borrar el historial de consumo."""
    sub = active_subscription(db, user)
    if sub is None:
        return None
    sub.is_active = False
    db.commit()
    return sub


def summary(sub: Subscription | None) -> dict:
    if sub is None:
        return {"plan": None, "used_gb": None, "remaining_gb": None, "traffic_gb": None,
                "expires_at": None, "unlimited": False}
    return {
        "used_gb": round(sub.traffic_used_bytes / 1024**3, 3),
        "remaining_gb": None if sub.unlimited else round(sub.remaining_bytes / 1024**3, 3),
        "traffic_gb": None if sub.unlimited else sub.traffic_gb,
        "expires_at": None if sub.unlimited else sub.expires_at.isoformat(),
        "unlimited": sub.unlimited,
    }


def set_unlimited(db: Session, user: User, enabled: bool) -> Subscription:
    """Marca la suscripción como ilimitada (sin cuota ni vencimiento) o lo revierte."""
    sub = active_subscription(db, user)
    now = datetime.utcnow()
    if sub is None:
        plan = db.scalar(select(Plan).order_by(Plan.traffic_gb.desc()))
        if plan is None:
            raise ValueError("No hay planes configurados")
        sub = Subscription(
            user_id=user.id,
            plan_id=plan.id,
            starts_at=now,
            expires_at=now + timedelta(days=plan.days),
            traffic_gb=plan.traffic_gb,
        )
        db.add(sub)
    sub.unlimited = enabled
    if not enabled and sub.expires_at <= now:
        sub.expires_at = now + timedelta(days=30)
    db.commit()
    return sub
