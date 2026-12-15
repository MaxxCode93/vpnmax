from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Device, Plan, User
from ..schemas import Me, PlanOut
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
    return user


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

    return Me(
        id=user.id,
        email=user.email,
        plan=plan.name if plan else None,
        expires_at=expires_at,
        traffic_gb=data["traffic_gb"],
        used_gb=data["used_gb"],
        remaining_gb=data["remaining_gb"],
        unlimited=data["unlimited"],
        max_devices=plan.max_devices if plan else None,
        devices_used=devices_used or 0,
    )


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
