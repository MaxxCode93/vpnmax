from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Plan, Subscription, User
from ..schemas import Me, PlanOut
from ..security import decode_token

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

    user = db.get(User, int(claims["sub"]))
    if user is None:
        raise HTTPException(status_code=401, detail="Usuario inexistente")
    return user


@router.get("/me", response_model=Me)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    sub = db.scalar(
        select(Subscription)
        .where(Subscription.user_id == user.id, Subscription.is_active.is_(True))
        .order_by(Subscription.expires_at.desc())
    )
    plan = db.get(Plan, sub.plan_id) if sub else None

    return Me(
        id=user.id,
        email=user.email,
        plan=plan.name if plan else None,
        expires_at=sub.expires_at.isoformat() if sub else None,
        traffic_gb=plan.traffic_gb if plan else None,
        max_devices=plan.max_devices if plan else None,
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
            price_cents=p.price_cents,
        )
        for p in rows
    ]
