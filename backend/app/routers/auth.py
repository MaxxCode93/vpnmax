from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import SystemSettings, User
from ..schemas import Credentials, TokenPair
from ..ratelimit import key_for, limiter
from ..security import create_token, decode_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)


def _client_ip(request: Request) -> str:
    """Obtiene la IP real del cliente detrás de Cloudflare / Nginx."""
    cf_ip = (request.headers.get("cf-connecting-ip") or "").strip()
    if cf_ip:
        return cf_ip
    xff = (request.headers.get("x-forwarded-for") or "").strip()
    if xff:
        return xff.split(",")[0].strip()
    return request.client.host if request.client else "desconocido"


def get_system_settings(db: Session) -> SystemSettings:
    row = db.get(SystemSettings, 1)
    if row is None:
        row = SystemSettings(
            id=1,
            login_enabled=True,
            register_enabled=True,
            maintenance_mode=False,
            maintenance_message="Estamos realizando mejoras en la plataforma. Volvemos pronto.",
        )
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


@router.get("/status")
def auth_status(db: Session = Depends(get_db)):
    cfg = get_system_settings(db)
    return {
        "login_enabled": bool(cfg.login_enabled),
        "register_enabled": bool(cfg.register_enabled),
        "maintenance_mode": bool(cfg.maintenance_mode),
        "maintenance_message": cfg.maintenance_message,
        "turnstile_site_key": settings().turnstile_site_key.strip() or None,
        "turnstile_login_enabled": bool(cfg.turnstile_login_enabled),
        "turnstile_register_enabled": bool(cfg.turnstile_register_enabled),
    }


@router.post("/register", response_model=TokenPair, status_code=status.HTTP_201_CREATED)
def register(request: Request, payload: Credentials, db: Session = Depends(get_db)):
    cfg = get_system_settings(db)
    if cfg.maintenance_mode:
        raise HTTPException(
            status_code=503,
            detail="Sistema en modo mantenimiento. Inténtalo más tarde.",
        )
    if not cfg.register_enabled:
        raise HTTPException(
            status_code=403,
            detail="El registro de nuevas cuentas está deshabilitado temporalmente.",
        )
    # Cada alta cuenta como intento: limita el alta masiva de cuentas desde una misma conexión.
    client = _client_ip(request)
    key = key_for("registro", client)
    espera = limiter.remaining_lock(key)
    if espera:
        raise HTTPException(
            status_code=429,
            detail=f"Demasiados registros. Espera {espera // 60 + 1} minuto(s).",
            headers={"Retry-After": str(espera)},
        )

    email = payload.email.strip().lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(status_code=409, detail="Ese correo ya está registrado")
    limiter.register_failure(key)

    user = User(email=email, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()

    return TokenPair(access=create_token(user.id, "access"), refresh=create_token(user.id, "refresh"))


@router.post("/login", response_model=TokenPair)
def login(payload: Credentials, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    key = key_for("app", email)
    espera = limiter.remaining_lock(key)
    if espera:
        raise HTTPException(
            status_code=429,
            detail=f"Demasiados intentos. Espera {espera // 60 + 1} minuto(s).",
            headers={"Retry-After": str(espera)},
        )

    user = db.scalar(select(User).where(func.lower(User.email) == email))
    if user is None or not verify_password(payload.password, user.password_hash):
        limiter.register_failure(key)
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Cuenta suspendida")
    cfg = get_system_settings(db)
    if cfg.maintenance_mode and not user.is_admin:
        raise HTTPException(
            status_code=503,
            detail="Sistema en modo mantenimiento. Solo acceso para administradores.",
        )
    if not cfg.login_enabled and not user.is_admin:
        raise HTTPException(
            status_code=403,
            detail="El inicio de sesión está deshabilitado temporalmente.",
        )
    limiter.register_success(key)

    user.last_login = datetime.utcnow()
    db.commit()

    return TokenPair(access=create_token(user.id, "access"), refresh=create_token(user.id, "refresh"))


@router.post("/refresh", response_model=TokenPair)
def refresh(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(status_code=401, detail="Falta el token de refresco")
    try:
        claims = decode_token(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Token inválido")
    if claims.get("typ") != "refresh":
        raise HTTPException(status_code=401, detail="Se esperaba un token de refresco")

    # La sesión se renueva sola mientras la cuenta exista y siga activa.
    user = db.get(User, int(claims["sub"]))
    if user is None:
        raise HTTPException(status_code=401, detail="Usuario inexistente")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Cuenta suspendida")
    cfg = get_system_settings(db)
    if cfg.maintenance_mode and not user.is_admin:
        raise HTTPException(
            status_code=503,
            detail="Sistema en modo mantenimiento. Solo acceso para administradores.",
        )

    return TokenPair(access=create_token(user.id, "access"), refresh=create_token(user.id, "refresh"))
