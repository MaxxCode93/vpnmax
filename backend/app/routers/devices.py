"""Dispositivos de la cuenta, para la pantalla "Tu cuenta" de la web."""
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Device, User
from .account import current_user

router = APIRouter(prefix="/me", tags=["devices"])


class DeviceOut(BaseModel):
    name: str
    platform: str
    # IP fija del dispositivo dentro del túnel. Las claves nunca se exponen.
    wg_ip: str | None = None
    created_at: str
    # Si tiene fecha, el dispositivo está revocado y ya no cuenta contra el límite del plan.
    revoked_at: str | None = None


@router.get("/devices", response_model=list[DeviceOut])
def devices(user: User = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Device).where(Device.user_id == user.id).order_by(Device.created_at.desc())
    ).all()
    # Las fechas se guardan en UTC "ingenuo": se declara la zona, igual que en /me.
    return [
        DeviceOut(
            name=d.name,
            platform=d.platform,
            wg_ip=d.wg_ip,
            created_at=d.created_at.isoformat() + "Z",
            revoked_at=d.revoked_at.isoformat() + "Z" if d.revoked_at else None,
        )
        for d in rows
    ]
