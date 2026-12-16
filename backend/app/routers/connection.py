from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..awg import (
    allocate_ip,
    build_config,
    build_wireguard_config,
    generate_keypair,
    wireguard_enabled,
    wireguard_ip,
)
from ..config import settings
from ..ikev2 import build_config as build_ikev2_config
from ..ikev2 import ikev2_enabled, new_credentials
from ..db import get_db
from ..models import Device, Plan, Subscription, UsageDaily, User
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
        "unlimited": sub.unlimited,
        "remaining_gb": None if sub.unlimited else round(sub.remaining_bytes / 1024**3, 3),
    }


@router.post("/usage")
def usage(request: Request, payload: UsageIn, db: Session = Depends(get_db)):
    """Suma el consumo de una sesión. Lo llama el script client-disconnect del VPS."""
    _internal(request)
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario inexistente")

    sub = active_subscription(db, user)
    if sub is None:
        return {"ok": False, "reason": "sin plan activo"}

    delta = max(0, payload.rx_bytes) + max(0, payload.tx_bytes)
    sub.traffic_used_bytes += delta

    # Histórico diario (UTC) para los gráficos de la web: se suma al día de hoy.
    if delta > 0:
        today = datetime.utcnow().date()
        daily = db.scalar(
            select(UsageDaily).where(UsageDaily.user_id == user.id, UsageDaily.day == today)
        )
        if daily is None:
            daily = UsageDaily(user_id=user.id, day=today, bytes=0)
            db.add(daily)
        daily.bytes += delta

    db.commit()
    return {
        "ok": True,
        "used_bytes": sub.traffic_used_bytes,
        "remaining_gb": round(sub.remaining_bytes / 1024**3, 3),
    }


def _internal(request: Request) -> None:
    """Candado para los endpoints que solo usa el VPS (sincronizador de peers)."""
    if request.headers.get("X-Internal-Token") != settings().internal_token:
        raise HTTPException(status_code=401, detail="Token interno inválido")


PROTOCOLS = ("amneziawg", "wireguard", "ikev2")


@router.get("/protocols")
def protocols(user: User = Depends(current_user)):
    """Modos de conexión que el servidor ofrece ahora. La app solo muestra estos."""
    out = [{"id": "amneziawg", "name": "AmneziaWG"}]
    if wireguard_enabled():
        out.append({"id": "wireguard", "name": "WireGuard"})
    if ikev2_enabled():
        out.append({"id": "ikev2", "name": "IKEv2"})
    return out


def _device_for_config(user: User, device: str, db: Session) -> Device:
    """Dispositivo del usuario listo para entregar config (claves e IP fija incluidas).

    Es común a todos los modos: un plan = un dispositivo, sea cual sea el protocolo.
    Valida plan activo, cuota y límite de dispositivos; un nombre revocado se
    reutiliza con claves nuevas.
    """
    sub = active_subscription(db, user)
    if sub is None:
        raise HTTPException(status_code=402, detail="Sin plan activo: paga y el admin lo activa")
    if sub.remaining_bytes <= 0:
        raise HTTPException(status_code=402, detail="Cuota agotada: compra otro plan para sumar GB")

    plan = db.get(Plan, sub.plan_id)
    limit = plan.max_devices if plan else 1
    rows = db.scalars(select(Device).where(Device.user_id == user.id)).all()
    row = next((d for d in rows if d.name == device), None)

    if row is None:
        activos = [d for d in rows if d.revoked_at is None]
        if len(activos) >= limit:
            raise HTTPException(
                status_code=409,
                detail=f"Tu plan permite {limit} dispositivo(s). Revoca uno o cambia de plan.",
            )
        private_key, public_key = generate_keypair()
        row = Device(
            user_id=user.id,
            name=device,
            platform="android",
            wg_private_key=private_key,
            wg_public_key=public_key,
            wg_ip=allocate_ip(db),
        )
        db.add(row)
        db.commit()

    # Un dispositivo revocado puede volver a usarse con el mismo nombre: se le dan
    # claves nuevas (la configuración del teléfono perdido deja de valer) y vuelve a
    # contar en el límite de dispositivos del plan.
    if row.revoked_at is not None:
        activos = [d for d in rows if d.revoked_at is None]
        if len(activos) >= limit:
            raise HTTPException(
                status_code=409,
                detail=f"Tu plan permite {limit} dispositivo(s). Revoca uno o cambia de plan.",
            )
        private_key, public_key = generate_keypair()
        row.revoked_at = None
        row.wg_private_key = private_key
        row.wg_public_key = public_key
        row.created_at = datetime.utcnow()
        db.commit()

    # Dispositivo creado antes por el perfil OpenVPN: le faltan claves/IP de AmneziaWG.
    if not row.wg_private_key or not row.wg_public_key or not row.wg_ip:
        private_key, public_key = generate_keypair()
        row.wg_private_key = row.wg_private_key or private_key
        row.wg_public_key = row.wg_public_key or public_key
        row.wg_ip = row.wg_ip or allocate_ip(db)
        db.commit()

    return row


def _config_response(body: str, device: str) -> Response:
    return Response(
        content=body,
        media_type="text/plain",
        headers={"Content-Disposition": f'attachment; filename="vpnmax-{device}.conf"'},
    )


@router.get("/amneziawg")
def amneziawg(
    device: str = "android",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Config AmneziaWG del dispositivo. Crea sus claves e IP fija la primera vez."""
    row = _device_for_config(user, device, db)
    return _config_response(build_config(row, user.email), device)


@router.get("/wireguard")
def wireguard(
    device: str = "android",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Config WireGuard estándar del mismo dispositivo (mismas claves, subred propia)."""
    if not wireguard_enabled():
        raise HTTPException(status_code=503, detail="Este modo de conexión no está disponible")
    row = _device_for_config(user, device, db)
    return _config_response(build_wireguard_config(row, user.email), device)


@router.get("/ikev2")
def ikev2(
    device: str = "android",
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    """Datos del perfil IKEv2 del mismo dispositivo (JSON). Crea sus credenciales EAP la primera vez."""
    if not ikev2_enabled():
        raise HTTPException(status_code=503, detail="Este modo de conexión no está disponible")
    row = _device_for_config(user, device, db)
    if not row.ikev2_user or not row.ikev2_password:
        row.ikev2_user, row.ikev2_password = new_credentials()
        db.commit()
    return build_ikev2_config(row)


@router.get("/peers")
def peers(request: Request, proto: str = "amneziawg", db: Session = Depends(get_db)):
    """Peers que deben estar en la interfaz del modo (`awg0` o `wg0`): solo planes activos, sin vencer y con saldo."""
    _internal(request)
    if proto not in PROTOCOLS:
        raise HTTPException(status_code=400, detail="Protocolo desconocido")
    if proto == "wireguard" and not wireguard_enabled():
        return []
    if proto == "ikev2" and not ikev2_enabled():
        return []
    out = []
    subs = db.scalars(
        select(Subscription).where(Subscription.is_active.is_(True))
    ).all()
    for sub in subs:
        user = db.get(User, sub.user_id)
        if user is None or not user.is_active:
            continue
        if not sub.unlimited and (sub.expires_at <= datetime.utcnow() or sub.remaining_bytes <= 0):
            continue
        for device in db.scalars(
            select(Device).where(
                Device.user_id == user.id,
                Device.revoked_at.is_(None),
                (Device.ikev2_user.is_not(None) if proto == "ikev2" else Device.wg_public_key.is_not(None)),
            )
        ).all():
            if proto == "ikev2":
                # strongSwan carga estas credenciales en su archivo de secretos (solo con token interno).
                out.append(
                    {
                        "username": device.ikev2_user,
                        "password": device.ikev2_password,
                        "email": user.email,
                        "device": device.name,
                    }
                )
                continue
            out.append(
                {
                    "public_key": device.wg_public_key,
                    "ip": wireguard_ip(device.wg_ip) if proto == "wireguard" else device.wg_ip,
                    "email": user.email,
                    "device": device.name,
                }
            )
    return out
