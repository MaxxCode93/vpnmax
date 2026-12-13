from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Device, User
from ..ovpn import build_profile
from ..schemas import Credentials, UsageIn
from ..security import verify_password
from ..subscriptions import active_subscription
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


@router.post("/authenticate")
def authenticate(payload: Credentials, db: Session = Depends(get_db)):
    """Valida usuario/contraseña para el servidor OpenVPN (auth-user-pass-verify).

    No emite tokens ni toca dispositivos: solo responde 200/401/403, que es lo
    que necesita el script de autenticación de OpenVPN. El control de cuota y
    de suscripción entra en F1.
    """
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Cuenta inactiva")

    sub = active_subscription(db, user)
    if sub is None:
        raise HTTPException(status_code=402, detail="Sin plan activo: paga y el admin lo activa")
    if sub.remaining_bytes <= 0:
        raise HTTPException(status_code=402, detail="Cuota agotada: compra otro plan para sumar GB")

    user.last_login = datetime.utcnow()
    db.commit()
    return {
        "ok": True,
        "user_id": user.id,
        "email": user.email,
        "remaining_gb": round(sub.remaining_bytes / 1024**3, 3),
    }


@router.post("/usage")
def usage(payload: UsageIn, db: Session = Depends(get_db)):
    """Suma el consumo de una sesión. Lo llama el script client-disconnect del VPS."""
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario inexistente")

    sub = active_subscription(db, user)
    if sub is None:
        return {"ok": False, "reason": "sin plan activo"}

    sub.traffic_used_bytes += max(0, payload.rx_bytes) + max(0, payload.tx_bytes)
    db.commit()
    return {
        "ok": True,
        "used_bytes": sub.traffic_used_bytes,
        "remaining_gb": round(sub.remaining_bytes / 1024**3, 3),
    }
