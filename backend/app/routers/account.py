from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Device, Plan, PurchaseRequest, Subscription, UsageDaily, User
from ..purchases import pending_for
from ..schemas import Me, PlanOut, PurchaseOut, UsageDayOut
from ..security import decode_token
from ..subscriptions import active_subscription, summary

router = APIRouter(tags=["account"])
bearer = HTTPBearer(auto_error=False)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None:
        raise HTTPException(status_code=401, detail="Falta el token de acceso")
    try:
        claims = decode_token(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Token inválido")
    # Un refresh token (30 días) no debe valer como token de acceso.
    if claims.get("typ") != "access":
        raise HTTPException(status_code=401, detail="Token inválido")

    user = db.get(User, int(claims["sub"]))
    if user is None:
        raise HTTPException(status_code=401, detail="Usuario inexistente")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Cuenta suspendida")
    return user


def purchase_out(req: PurchaseRequest) -> PurchaseOut:
    """Las fechas son UTC ingenuas en la base: se declaran con Z para el cliente."""
    return PurchaseOut(
        id=req.id,
        plan_id=req.plan_id,
        plan=req.plan_name,
        price_cup=req.price_cup,
        status=req.status,
        created_at=req.created_at.isoformat() + "Z",
        resolved_at=req.resolved_at.isoformat() + "Z" if req.resolved_at else None,
        admin_note=req.admin_note,
    )


@router.get("/me", response_model=Me)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    sub = active_subscription(db, user)
    plan = db.get(Plan, sub.plan_id) if sub else None
    data = summary(sub)

    devices_used = db.scalar(
        select(func.count()).select_from(Device).where(
            Device.user_id == user.id, Device.revoked_at.is_(None)
        )
    )

    # Las fechas se guardan en UTC "ingenuo": se declara la zona para que el
    # cliente no las interprete en su hora local.
    expires_at = data["expires_at"]
    if expires_at is not None:
        expires_at += "Z"

    # Ciclo actual (solo con cuota y vencimiento): inicio, días comprados en total y
    # los que quedan. Los días/GB de cada compra se suman al plan activo.
    started_at = days_total = days_left = None
    if sub is not None and not sub.unlimited:
        started_at = sub.starts_at.isoformat() + "Z"
        days_total = max(0, (sub.expires_at - sub.starts_at).days)
        days_left = max(0, (sub.expires_at - datetime.utcnow()).days)

    # Sin plan activo: se busca la última suscripción para distinguir "se venció"
    # de "nunca tuvo plan".
    expired_plan = expired_at = None
    if sub is None:
        last = db.scalar(
            select(Subscription)
            .where(Subscription.user_id == user.id)
            .order_by(Subscription.expires_at.desc())
        )
        if last is not None:
            last_plan = db.get(Plan, last.plan_id)
            expired_plan = last_plan.name if last_plan else None
            expired_at = last.expires_at.isoformat() + "Z"

    return Me(
        id=user.id,
        email=user.email,
        is_admin=bool(user.is_admin),
        plan=plan.name if plan else None,
        expires_at=expires_at,
        traffic_gb=data["traffic_gb"],
        used_gb=data["used_gb"],
        remaining_gb=data["remaining_gb"],
        unlimited=data["unlimited"],
        max_devices=plan.max_devices if plan else None,
        devices_used=devices_used or 0,
        pending_purchase=purchase_out(pending) if (pending := pending_for(db, user)) else None,
        started_at=started_at,
        days_total=days_total,
        days_left=days_left,
        expired_plan=expired_plan,
        expired_at=expired_at,
    )


@router.get("/me/usage", response_model=list[UsageDayOut])
def my_usage(
    days: int = 30,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Consumo por día (UTC) de los últimos `days` días, con los días sin tráfico en cero.

    Es el detalle diario: el total del ciclo lo lleva Subscription.traffic_used_bytes
    (y /me lo devuelve como used_gb).
    """
    if days < 1 or days > 90:
        raise HTTPException(status_code=422, detail="days debe estar entre 1 y 90")
    today = datetime.utcnow().date()
    start = today - timedelta(days=days - 1)
    rows = db.scalars(
        select(UsageDaily).where(UsageDaily.user_id == user.id, UsageDaily.day >= start)
    ).all()
    by_day = {r.day: r.bytes for r in rows}
    return [
        UsageDayOut(day=(start + timedelta(days=i)).isoformat(), bytes=by_day.get(start + timedelta(days=i), 0))
        for i in range(days)
    ]


@router.get("/plans", response_model=list[PlanOut])
def plans(db: Session = Depends(get_db)):
    rows = db.scalars(select(Plan).where(Plan.is_active.is_(True))).all()
    return [
        PlanOut(
            id=p.id,
            name=p.name,
            days=p.days,
            traffic_gb=p.traffic_gb,
            max_devices=p.max_devices,
            price_cup=p.price_cup,
        )
        for p in rows
    ]
