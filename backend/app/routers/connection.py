from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Device, User
from ..ovpn import build_profile
from .account import current_user

router = APIRouter(prefix="/connection", tags=["connection"])


@router.get("/profile")
def profile(
    device: str = "android",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Devuelve el .ovpn del dispositivo. F1 añadirá el certificado por usuario."""
    if not db.scalar(select(Device).where(Device.user_id == user.id, Device.name == device)):
        row = Device(user_id=user.id, name=device)
        db.add(row)
        db.commit()

    try:
        body = build_profile(user.email, device)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc))

    return Response(
        content=body,
        media_type="application/x-openvpn-profile",
        headers={"Content-Disposition": f'attachment; filename="vpnmax-{device}.ovpn"'},
    )


@router.post("/revoke")
def revoke(device: str, user: User = Depends(current_user), db: Session = Depends(get_db)):
    row = db.scalar(select(Device).where(Device.user_id == user.id, Device.name == device))
    if row is None:
        raise HTTPException(status_code=404, detail="Dispositivo no encontrado")
    row.revoked_at = datetime.utcnow()
    db.commit()
    return {"device": device, "revoked": True}
