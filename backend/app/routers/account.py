from datetime import datetime, timedelta
import hashlib
import hmac
import secrets

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import mailer
from ..db import get_db
from ..models import AuditLog, SystemSettings, Device, PasswordChangeCode, Plan, PurchaseRequest, Subscription, UsageDaily, User
from ..purchases import pending_for
from ..schemas import Me, PasswordChangeConfirmIn, PasswordChangeRequestOut, PlanOut, PurchaseOut, UsageDayOut
from ..security import decode_token, hash_password, verify_password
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
    sys_cfg = db.get(SystemSettings, 1)
    if sys_cfg and sys_cfg.maintenance_mode and not user.is_admin:
        raise HTTPException(status_code=503, detail="Sistema en modo mantenimiento")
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
        payment_method=req.payment_method,
        payment_ref=req.payment_ref,
        has_proof=bool(req.proof_filename),
        claimed_by=req.claimed_by,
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
        created_at=user.created_at.isoformat() + "Z" if user.created_at else None,
        last_login=user.last_login.isoformat() + "Z" if user.last_login else None,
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


def _hash_otp(code: str) -> str:
    return hashlib.sha256(code.strip().encode("utf-8")).hexdigest()


@router.post("/me/password/request-code", response_model=PasswordChangeRequestOut)
def request_password_change_code(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if not mailer.enabled():
        raise HTTPException(
            status_code=503,
            detail="El servicio de correo no está configurado en el servidor",
        )

    now = datetime.utcnow()
    recent = db.scalar(
        select(PasswordChangeCode)
        .where(
            PasswordChangeCode.user_id == user.id,
            PasswordChangeCode.created_at > now - timedelta(seconds=60),
        )
        .order_by(PasswordChangeCode.id.desc())
    )
    if recent is not None:
        raise HTTPException(
            status_code=429,
            detail="Espera unos segundos antes de solicitar otro código",
        )

    # Invalida códigos previos sin usar del mismo usuario
    prev_rows = db.scalars(
        select(PasswordChangeCode).where(
            PasswordChangeCode.user_id == user.id,
            PasswordChangeCode.used_at.is_(None),
        )
    ).all()
    for row in prev_rows:
        row.used_at = now

    code = f"{secrets.randbelow(1_000_000):06d}"
    expires_minutes = 15
    db.add(
        PasswordChangeCode(
            user_id=user.id,
            code_hash=_hash_otp(code),
            expires_at=now + timedelta(minutes=expires_minutes),
        )
    )
    db.commit()

    mailer.password_change_code(user.email, code, expires_minutes=expires_minutes)
    return PasswordChangeRequestOut(
        sent=True,
        email=user.email,
        expires_in_minutes=expires_minutes,
    )


@router.post("/me/password/confirm")
def confirm_password_change(
    body: PasswordChangeConfirmIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta")

    if body.new_password == body.current_password:
        raise HTTPException(
            status_code=400,
            detail="La nueva contraseña debe ser distinta a la actual",
        )

    now = datetime.utcnow()
    row = db.scalar(
        select(PasswordChangeCode)
        .where(
            PasswordChangeCode.user_id == user.id,
            PasswordChangeCode.used_at.is_(None),
            PasswordChangeCode.expires_at > now,
        )
        .order_by(PasswordChangeCode.id.desc())
    )
    if row is None:
        raise HTTPException(
            status_code=400,
            detail="No hay un código vigente; solicita uno nuevo",
        )

    if row.attempts >= 5:
        row.used_at = now
        db.commit()
        raise HTTPException(
            status_code=429,
            detail="Demasiados intentos fallidos; solicita un nuevo código",
        )

    if not hmac.compare_digest(row.code_hash, _hash_otp(body.code)):
        row.attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Código de verificación incorrecto")

    row.used_at = now
    user.password_hash = hash_password(body.new_password)
    db.add(
        AuditLog(
            actor=user.email,
            action="password_change",
            target=user.email,
            detail="Cambio de contraseña verificado por correo",
        )
    )
    db.commit()

    mailer.password_changed_notice(user.email)
    return {"ok": True}
