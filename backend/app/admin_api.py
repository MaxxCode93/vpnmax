"""API JSON del panel de administración para la web (W7 · B4; único panel desde W8).

Sustituye al panel HTML que vivía en `admin_web.py` (retirado en W8). Autenticación: token de
acceso (Bearer) de una cuenta con `users.is_admin = TRUE`. Cada acción deja rastro en `audit_log`
con el correo del admin como actor.

La web muestra la pestaña «Admin» solo cuando `GET /me` devuelve `is_admin: true`. Las rutas
antiguas `/admin...` que no son JSON redirigen a la web (ver `main.py`).
"""
from __future__ import annotations

import csv
import io
from datetime import datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import mailer, purchases as shop
from .audit import log_action
from .awg import wireguard_enabled
from .config import settings
from .db import get_db
from .ikev2 import ikev2_enabled
from .models import AdminWhatsapp, AuditLog, Device, EmailTemplate, PaymentAccount, PaymentSettings, SystemSettings, Plan, PurchaseRequest, Subscription, UsageDaily, User
from .routers.account import current_user
from .security import hash_password
from .subscriptions import active_subscription, cut, extend, grant, set_unlimited, summary

router = APIRouter(prefix="/admin/api", tags=["admin-api"])

PAGE_SIZE = 40
SOON_DAYS = 3  # «vence pronto»: 3 días o menos (WD18)


# ------------------------------------------------------------------ utilidades

def _iso(value: datetime | None) -> str | None:
    """Las fechas se guardan en UTC ingenuo: se declaran con Z, como en /me."""
    return value.isoformat() + "Z" if value is not None else None


def _audit(db: Session, admin: User, action: str, target: str = "", detail: str = "") -> None:
    log_action(db, action, target, detail, actor=admin.email)


def _get_user(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Usuario inexistente")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    """Cualquier usuario con sesión válida entra… salvo que no sea admin: entonces 403."""
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo para administradores")
    return user


def _active_map(db: Session) -> dict[int, Subscription]:
    now = datetime.utcnow()
    rows = db.scalars(
        select(Subscription).where(
            Subscription.is_active.is_(True),
            or_(Subscription.unlimited.is_(True), Subscription.expires_at > now),
        ).order_by(Subscription.expires_at.asc())
    ).all()
    return {row.user_id: row for row in rows}  # la última (más lejana) gana


def _devices_map(db: Session) -> dict[int, list[Device]]:
    out: dict[int, list[Device]] = {}
    for device in db.scalars(select(Device).order_by(Device.id)).all():
        out.setdefault(device.user_id, []).append(device)
    return out


def _pending_count(db: Session) -> int:
    return db.scalar(
        select(func.count()).select_from(PurchaseRequest).where(PurchaseRequest.status == shop.PENDING)
    ) or 0


def _admin_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(User).where(User.is_admin.is_(True))) or 0


def _audit_item(log: AuditLog) -> dict:
    return {
        "id": log.id,
        "at": _iso(log.at),
        "actor": log.actor,
        "action": log.action,
        "target": log.target,
        "detail": log.detail,
    }


# ---------------------------------------------------------------- esquemas de entrada

class ApproveIn(BaseModel):
    mode: Literal["sumar", "nuevo"] = "sumar"


class RejectIn(BaseModel):
    reason: str = Field(default="", max_length=300)


class UserCreateIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    is_admin: bool = False


class GrantIn(BaseModel):
    plan_id: int
    mode: Literal["sumar", "nuevo"] = "sumar"


class ExtendIn(BaseModel):
    days: int = 30


class PasswordIn(BaseModel):
    password: str = Field(min_length=8, max_length=128)


class DeleteIn(BaseModel):
    confirm: str = ""


class TestMailIn(BaseModel):
    to: EmailStr


class PlanWriteIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    days: int = 30
    traffic_gb: int = 0
    max_devices: int = 1
    price_cup: int = 0
    is_active: bool = True


def _plan_fields(payload: PlanWriteIn) -> dict:
    name = " ".join(payload.name.split())[:80]
    if not name:
        raise HTTPException(status_code=422, detail="El plan necesita un nombre")
    return {
        "name": name,
        "days": max(1, min(payload.days, 3650)),
        "traffic_gb": max(0, payload.traffic_gb),
        "max_devices": max(1, min(payload.max_devices, 20)),
        "price_cup": max(0, payload.price_cup),
    }


# ----------------------------------------------------------------------- resumen

@router.get("/overview")
def overview(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    now = datetime.utcnow()
    users = db.scalars(select(User).order_by(User.id.desc())).all()
    actives = _active_map(db)
    pending = _pending_count(db)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    new_7d = sum(1 for u in users if u.created_at and u.created_at > now - timedelta(days=7))
    soon = sorted(
        (
            (u, s)
            for u in users
            if (s := actives.get(u.id)) and not s.unlimited
            and s.expires_at < now + timedelta(days=SOON_DAYS)
        ),
        key=lambda pair: pair[1].expires_at,
    )
    active_devices = db.scalar(
        select(func.count()).select_from(Device).where(Device.revoked_at.is_(None))
    ) or 0
    rev_month = db.scalar(
        select(func.coalesce(func.sum(PurchaseRequest.price_cup), 0)).where(
            PurchaseRequest.status == shop.APPROVED, PurchaseRequest.resolved_at >= month_start
        )
    ) or 0
    rev_total = db.scalar(
        select(func.coalesce(func.sum(PurchaseRequest.price_cup), 0)).where(
            PurchaseRequest.status == shop.APPROVED
        )
    ) or 0
    used_gb_active = round(sum(s.traffic_used_bytes for s in actives.values()) / 1024**3, 3)

    pending_rows = db.scalars(
        select(PurchaseRequest)
        .where(PurchaseRequest.status == shop.PENDING)
        .order_by(PurchaseRequest.id)
        .limit(5)
    ).all()
    top = sorted(
        ((u, s) for u in users if (s := actives.get(u.id)) and not s.unlimited),
        key=lambda pair: pair[1].traffic_used_bytes,
        reverse=True,
    )[:5]
    logs = db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(8)).all()

    return {
        "stats": {
            "pending": pending,
            "total_users": len(users),
            "new_7d": new_7d,
            "with_plan": len(actives),
            "without_plan": len(users) - len(actives),
            "expiring_soon": len(soon),
            "unlimited": sum(1 for s in actives.values() if s.unlimited),
            "suspended": sum(1 for u in users if not u.is_active),
            "active_devices": active_devices,
            "used_gb_active": used_gb_active,
            "rev_month_cup": int(rev_month),
            "rev_total_cup": int(rev_total),
        },
        "pending_preview": [
            {
                "id": r.id,
                "user_email": r.user.email if r.user else "",
                "plan": r.plan_name,
                "price_cup": r.price_cup,
                "created_at": _iso(r.created_at),
            }
            for r in pending_rows
        ],
        "expiring_soon_list": [
            {
                "user_id": u.id,
                "email": u.email,
                "expires_at": _iso(s.expires_at),
                "remaining_gb": summary(s)["remaining_gb"],
            }
            for u, s in soon[:8]
        ],
        "top_consumers": [
            {
                "user_id": u.id,
                "email": u.email,
                "used_gb": round(s.traffic_used_bytes / 1024**3, 3),
                "traffic_gb": s.traffic_gb,
            }
            for u, s in top
        ],
        "recent_logs": [_audit_item(log) for log in logs],
    }


# -------------------------------------------------------------------- solicitudes

def _purchase_item(req: PurchaseRequest, actives: dict[int, Subscription]) -> dict:
    return {
        "id": req.id,
        "user_id": req.user_id,
        "user_email": req.user.email if req.user else "",
        "plan_id": req.plan_id,
        "plan": req.plan_name,
        "price_cup": req.price_cup,
        "status": req.status,
        "contact": req.contact,
        "user_note": req.user_note,
        "admin_note": req.admin_note,
        "created_at": _iso(req.created_at),
        "resolved_at": _iso(req.resolved_at),
        "resolved_by": req.resolved_by,
        "user_has_active_plan": req.user_id in actives,
        "payment_method": req.payment_method,
        "payment_ref": req.payment_ref,
        "has_proof": bool(req.proof_filename),
        "claimed_by": req.claimed_by if (req.claimed_by and req.claimed_at and req.claimed_at > datetime.utcnow() - timedelta(minutes=shop.CLAIM_TTL_MINUTES)) else None,
        "claimed_at": _iso(req.claimed_at) if (req.claimed_by and req.claimed_at and req.claimed_at > datetime.utcnow() - timedelta(minutes=shop.CLAIM_TTL_MINUTES)) else None,
    }


@router.get("/purchases")
def purchases(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    actives = _active_map(db)
    waiting = db.scalars(
        select(PurchaseRequest)
        .where(PurchaseRequest.status == shop.PENDING)
        .order_by(PurchaseRequest.id)
    ).all()
    history = db.scalars(
        select(PurchaseRequest)
        .where(PurchaseRequest.status != shop.PENDING)
        .order_by(PurchaseRequest.id.desc())
        .limit(60)
    ).all()
    return {
        "pending": [_purchase_item(r, actives) for r in waiting],
        "history": [_purchase_item(r, actives) for r in history],
    }


def _csv_cell(value: object) -> str:
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text  # evita fórmulas en Excel


@router.get("/purchases/export.csv")
def export_purchases(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["id", "usuario", "plan", "precio_cup", "estado", "creada_utc", "resuelta_utc",
                     "por", "contacto", "nota_usuario", "nota_admin"])
    for req in db.scalars(select(PurchaseRequest).order_by(PurchaseRequest.id)).all():
        writer.writerow([
            _csv_cell(v) for v in (
                req.id, req.user.email if req.user else "", req.plan_name, req.price_cup, req.status,
                req.created_at, req.resolved_at, req.resolved_by, req.contact, req.user_note,
                req.admin_note,
            )
        ])
    return Response(
        out.getvalue(),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="solicitudes.csv"',
            "Cache-Control": "no-store",
        },
    )


@router.post("/purchases/{request_id}/approve")
def approve_purchase(
    request_id: int,
    payload: ApproveIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        shop.approve(db, request_id, stack=(payload.mode != "nuevo"), actor=admin.email)
    except shop.PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return {"ok": True, "mail_sent": mailer.enabled()}


@router.post("/purchases/{request_id}/reject")
def reject_purchase(
    request_id: int,
    payload: RejectIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        shop.reject(db, request_id, payload.reason, actor=admin.email)
    except shop.PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return {"ok": True}


# ----------------------------------------------------------------------- clientes

def _device_item(device: Device) -> dict:
    return {
        "id": device.id,
        "name": device.name,
        "platform": device.platform,
        "wg_ip": device.wg_ip,
        "created_at": _iso(device.created_at),
        "revoked_at": _iso(device.revoked_at),
    }


def _user_item(user: User, sub: Subscription | None, plans: dict[int, Plan],
               devices: list[Device]) -> dict:
    subscription = None
    if sub is not None:
        plan = plans.get(sub.plan_id)
        data = summary(sub)
        subscription = {
            "plan_id": sub.plan_id,
            "plan_name": plan.name if plan else "Plan",
            "traffic_gb": data["traffic_gb"],
            "used_gb": data["used_gb"],
            "remaining_gb": data["remaining_gb"],
            "expires_at": None if sub.unlimited else _iso(sub.expires_at),
            "unlimited": bool(sub.unlimited),
        }
    return {
        "id": user.id,
        "email": user.email,
        "is_active": bool(user.is_active),
        "is_admin": bool(user.is_admin),
        "created_at": _iso(user.created_at),
        "last_login": _iso(user.last_login),
        "subscription": subscription,
        "devices": [_device_item(d) for d in devices],
    }


@router.get("/users")
def users(
    f: str = "todos",
    q: str = "",
    p: int = 1,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    now = datetime.utcnow()
    actives, devices = _active_map(db), _devices_map(db)
    plans = {plan.id: plan for plan in db.scalars(select(Plan)).all()}
    needle = q.strip().lower()[:80]

    rows = [
        u for u in db.scalars(select(User).order_by(User.id.desc())).all()
        if needle in u.email.lower()
    ]

    def keep(user: User) -> bool:
        sub = actives.get(user.id)
        return {
            "plan": sub is not None,
            "sinplan": sub is None,
            "vence": bool(sub and not sub.unlimited
                          and sub.expires_at < now + timedelta(days=SOON_DAYS)),
            "suspendidos": not user.is_active,
        }.get(f, True)

    rows = [u for u in rows if keep(u)]
    pages = max(1, -(-len(rows) // PAGE_SIZE))
    page = min(max(1, p), pages)
    chunk = rows[(page - 1) * PAGE_SIZE: page * PAGE_SIZE]
    return {
        "total": len(rows),
        "page": page,
        "pages": pages,
        "items": [_user_item(u, actives.get(u.id), plans, devices.get(u.id, [])) for u in chunk],
    }


@router.post("/users", status_code=201)
def create_user(payload: UserCreateIn, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        raise HTTPException(status_code=409, detail="Ese correo ya existe")
    user = User(email=email, password_hash=hash_password(payload.password),
                is_admin=bool(payload.is_admin))
    db.add(user)
    db.commit()
    _audit(db, admin, "cuenta creada", email, "admin" if user.is_admin else "")
    db.commit()
    return {"id": user.id, "email": user.email, "is_admin": bool(user.is_admin)}


@router.post("/users/{user_id}/grant")
def grant_plan(user_id: int, payload: GrantIn, admin: User = Depends(require_admin),
               db: Session = Depends(get_db)):
    user, plan = _get_user(db, user_id), db.get(Plan, payload.plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan inexistente")
    if payload.mode == "nuevo":
        current = active_subscription(db, user)
        if current is not None:
            current.is_active = False
            db.commit()
    sub = grant(db, user, plan)
    _audit(db, admin, "plan dado", user.email, f"{plan.name} ({payload.mode})")
    db.commit()
    return {
        "ok": True,
        "plan": plan.name,
        "traffic_gb": sub.traffic_gb,
        "expires_at": None if sub.unlimited else _iso(sub.expires_at),
        "unlimited": bool(sub.unlimited),
    }


@router.post("/users/{user_id}/extend")
def extend_plan(user_id: int, payload: ExtendIn, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    user = _get_user(db, user_id)
    days = max(1, min(payload.days, 365))
    try:
        sub = extend(db, user, days)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    _audit(db, admin, "días añadidos", user.email, f"+{days}")
    db.commit()
    return {"ok": True, "days": days, "expires_at": _iso(sub.expires_at)}


@router.post("/users/{user_id}/unlimited")
def toggle_unlimited(user_id: int, admin: User = Depends(require_admin),
                     db: Session = Depends(get_db)):
    user = _get_user(db, user_id)
    actual = active_subscription(db, user)
    try:
        sub = set_unlimited(db, user, not (actual is not None and actual.unlimited))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    _audit(db, admin, "ilimitado", user.email, "activado" if sub.unlimited else "quitado")
    db.commit()
    return {"ok": True, "unlimited": bool(sub.unlimited)}


@router.post("/users/{user_id}/cut")
def cut_plan(user_id: int, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = _get_user(db, user_id)
    cut(db, user)
    _audit(db, admin, "plan cortado", user.email)
    db.commit()
    return {"ok": True}


@router.post("/users/{user_id}/suspend")
def toggle_suspend(user_id: int, admin: User = Depends(require_admin),
                   db: Session = Depends(get_db)):
    user = _get_user(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="No puedes suspender tu propia cuenta")
    user.is_active = not user.is_active
    _audit(db, admin, "reactivada" if user.is_active else "suspendida", user.email)
    db.commit()
    return {"ok": True, "is_active": bool(user.is_active)}


@router.post("/users/{user_id}/admin")
def toggle_admin(user_id: int, admin: User = Depends(require_admin),
                 db: Session = Depends(get_db)):
    user = _get_user(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="No puedes quitarte el rol de administrador")
    if user.is_admin and _admin_count(db) <= 1:
        raise HTTPException(status_code=400, detail="Debe quedar al menos un administrador")
    user.is_admin = not user.is_admin
    _audit(db, admin, "admin dado" if user.is_admin else "admin quitado", user.email)
    db.commit()
    return {"ok": True, "is_admin": bool(user.is_admin)}


@router.post("/users/{user_id}/password")
def reset_password(user_id: int, payload: PasswordIn, admin: User = Depends(require_admin),
                   db: Session = Depends(get_db)):
    user = _get_user(db, user_id)
    user.password_hash = hash_password(payload.password)
    _audit(db, admin, "clave cambiada", user.email)
    db.commit()
    return {"ok": True}


@router.delete("/users/{user_id}")
def delete_user(user_id: int, payload: DeleteIn, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    user = _get_user(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propia cuenta")
    if payload.confirm.strip().upper() != "BORRAR":
        raise HTTPException(status_code=400, detail="Escribe BORRAR para confirmar la eliminación")
    if user.is_admin and _admin_count(db) <= 1:
        raise HTTPException(status_code=400, detail="Debe quedar al menos un administrador")
    email = user.email
    for model in (Device, Subscription, PurchaseRequest, UsageDaily):
        for row in db.scalars(select(model).where(model.user_id == user_id)).all():
            db.delete(row)
    db.delete(user)
    _audit(db, admin, "cuenta eliminada", email)
    db.commit()
    return {"ok": True}


@router.post("/devices/{device_id}/revoke")
def revoke_device(device_id: int, admin: User = Depends(require_admin),
                  db: Session = Depends(get_db)):
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Dispositivo inexistente")
    if device.revoked_at is None:
        device.revoked_at = datetime.utcnow()
        _audit(db, admin, "dispositivo revocado", f"#{device.user_id}", device.name)
        db.commit()
    return {"ok": True}


# ------------------------------------------------------------------------- planes

@router.get("/plans")
def plans(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(Plan).order_by(Plan.is_active.desc(), Plan.price_cup)).all()
    sold = dict(db.execute(
        select(PurchaseRequest.plan_id, func.count())
        .where(PurchaseRequest.status == shop.APPROVED)
        .group_by(PurchaseRequest.plan_id)
    ).all())
    return [
        {
            "id": p.id,
            "name": p.name,
            "days": p.days,
            "traffic_gb": p.traffic_gb,
            "max_devices": p.max_devices,
            "price_cup": p.price_cup,
            "is_active": bool(p.is_active),
            "sales_count": int(sold.get(p.id, 0)),
        }
        for p in rows
    ]


@router.post("/plans", status_code=201)
def create_plan(payload: PlanWriteIn, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    fields = _plan_fields(payload)
    plan = Plan(**fields, is_active=bool(payload.is_active))
    db.add(plan)
    db.commit()
    _audit(db, admin, "plan creado", plan.name, f'{plan.traffic_gb} GB · {plan.price_cup} CUP')
    db.commit()
    return {"id": plan.id, "name": plan.name}


@router.put("/plans/{plan_id}")
def update_plan(plan_id: int, payload: PlanWriteIn, admin: User = Depends(require_admin),
                db: Session = Depends(get_db)):
    plan = db.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(status_code=404, detail="Plan inexistente")
    fields = _plan_fields(payload)
    for key, value in fields.items():
        setattr(plan, key, value)
    plan.is_active = bool(payload.is_active)
    _audit(db, admin, "plan editado", plan.name,
           f'{plan.traffic_gb} GB · {plan.price_cup} CUP · {"visible" if plan.is_active else "oculto"}')
    db.commit()
    return {"ok": True}


# -------------------------------------------------------- actividad y sistema

@router.get("/audit")
def audit(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(200)).all()
    return [_audit_item(row) for row in rows]


class SystemSettingsIn(BaseModel):
    login_enabled: bool
    register_enabled: bool
    maintenance_mode: bool
    turnstile_login_enabled: bool = True
    turnstile_register_enabled: bool = True
    maintenance_message: str = Field(min_length=4, max_length=280)
    latest_version_code: int = Field(default=1, ge=1)
    latest_version_name: str = Field(default="0.1.0", min_length=1, max_length=32)
    min_supported_version_code: int = Field(default=1, ge=1)
    apk_download_url: str = Field(
        default="https://github.com/MaxxCode93/vpnmax/releases/latest/download/vpnmax-release.apk",
        min_length=8,
        max_length=500,
    )
    release_notes: str = Field(default="", max_length=500)


def _get_system_settings(db: Session) -> SystemSettings:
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


@router.get("/system")
def system(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    cfg = settings()
    sys_cfg = _get_system_settings(db)
    return {
        "settings": {
            "login_enabled": bool(sys_cfg.login_enabled),
            "register_enabled": bool(sys_cfg.register_enabled),
            "maintenance_mode": bool(sys_cfg.maintenance_mode),
            "maintenance_message": sys_cfg.maintenance_message,
            "turnstile_login_enabled": bool(sys_cfg.turnstile_login_enabled),
            "turnstile_register_enabled": bool(sys_cfg.turnstile_register_enabled),
            "latest_version_code": int(sys_cfg.latest_version_code or 1),
            "latest_version_name": sys_cfg.latest_version_name or "0.1.0",
            "min_supported_version_code": int(sys_cfg.min_supported_version_code or 1),
            "apk_download_url": sys_cfg.apk_download_url or "https://github.com/MaxxCode93/vpnmax/releases/latest/download/vpnmax-release.apk",
            "release_notes": sys_cfg.release_notes or "",
        },
        "mail_enabled": mailer.enabled(),
        "smtp_port": cfg.smtp_port,
        "smtp_security": cfg.smtp_security,
        "mail_from": cfg.mail_from,
        "admin_notify_email": cfg.admin_notify_email,
        "support_email": cfg.support_email,
        "server_utc": _iso(datetime.utcnow()),
        "protocols": {
            "amneziawg": True,
            "wireguard": bool(wireguard_enabled()),
            "ikev2": bool(ikev2_enabled()),
        },
    }


@router.post("/system/testmail")
def test_mail(payload: TestMailIn, admin: User = Depends(require_admin)):
    if not mailer.enabled():
        raise HTTPException(status_code=400, detail="El correo no está configurado (falta SMTP_HOST en .env)")
    to = payload.to.strip()
    mailer.send(to, "Prueba de correo · https://vpnmax.rhasoft.tech/", "Si lees esto, el correo saliente funciona.\n", wait=True)
    return {"ok": True, "to": to}


@router.post("/purchases/{request_id}/claim")
def claim_purchase(
    request_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        req = shop.claim_request(db, request_id, actor=admin.email)
    except shop.PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return {"ok": True, "claimed_by": req.claimed_by, "claimed_at": _iso(req.claimed_at)}


@router.post("/purchases/{request_id}/release")
def release_purchase(
    request_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        shop.release_request(db, request_id, actor=admin.email)
    except shop.PurchaseError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message)
    return {"ok": True}


class PaymentAccountIn(BaseModel):
    method: str = Field(pattern="^(bandec|bpa|saldo_movil)$")
    label: str = Field(min_length=2, max_length=80)
    account_number: str = Field(min_length=4, max_length=64)
    holder_name: str | None = Field(default=None, max_length=120)
    instructions: str | None = Field(default=None, max_length=255)
    is_active: bool = True


class AdminWhatsappIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(min_length=6, max_length=32)
    is_active: bool = True


class PaymentSettingsIn(BaseModel):
    proof_method_enabled: bool
    whatsapp_method_enabled: bool


def _get_payment_settings(db: Session) -> PaymentSettings:
    row = db.get(PaymentSettings, 1)
    if row is None:
        row = PaymentSettings(id=1, proof_method_enabled=True, whatsapp_method_enabled=True)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row


@router.get("/payment-config")
def get_payment_config(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    cfg = _get_payment_settings(db)
    accounts = db.scalars(select(PaymentAccount).order_by(PaymentAccount.method, PaymentAccount.id)).all()
    whatsapps = db.scalars(select(AdminWhatsapp).order_by(AdminWhatsapp.id)).all()
    return {
        "proof_method_enabled": bool(cfg.proof_method_enabled),
        "whatsapp_method_enabled": bool(cfg.whatsapp_method_enabled),
        "accounts": [
            {
                "id": a.id,
                "method": a.method,
                "label": a.label,
                "account_number": a.account_number,
                "holder_name": a.holder_name,
                "instructions": a.instructions,
                "is_active": bool(a.is_active),
            }
            for a in accounts
        ],
        "whatsapp_admins": [
            {
                "id": w.id,
                "name": w.name,
                "phone": w.phone,
                "is_active": bool(w.is_active),
            }
            for w in whatsapps
        ],
    }


@router.post("/payment-accounts", status_code=201)
def create_payment_account(
    payload: PaymentAccountIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = PaymentAccount(
        method=payload.method,
        label=payload.label.strip(),
        account_number=payload.account_number.strip(),
        holder_name=(payload.holder_name or "").strip() or None,
        instructions=(payload.instructions or "").strip() or None,
        is_active=payload.is_active,
    )
    db.add(row)
    log_action(db, "pago_creado", f"{row.method}: {row.account_number}", row.label, actor=admin.email)
    db.commit()
    return {"id": row.id}


@router.put("/payment-accounts/{account_id}")
def update_payment_account(
    account_id: int,
    payload: PaymentAccountIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.get(PaymentAccount, account_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Cuenta de pago no encontrada")
    row.method = payload.method
    row.label = payload.label.strip()
    row.account_number = payload.account_number.strip()
    row.holder_name = (payload.holder_name or "").strip() or None
    row.instructions = (payload.instructions or "").strip() or None
    row.is_active = payload.is_active
    log_action(db, "pago_editado", f"{row.method}: {row.account_number}", f"activa={row.is_active}", actor=admin.email)
    db.commit()
    return {"ok": True}


@router.delete("/payment-accounts/{account_id}")
def delete_payment_account(
    account_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.get(PaymentAccount, account_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Cuenta de pago no encontrada")
    log_action(db, "pago_eliminado", f"{row.method}: {row.account_number}", row.label, actor=admin.email)
    db.delete(row)
    db.commit()
    return {"ok": True}


@router.post("/whatsapp-admins", status_code=201)
def create_whatsapp_admin(
    payload: AdminWhatsappIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = AdminWhatsapp(
        name=payload.name.strip(),
        phone=payload.phone.strip(),
        is_active=payload.is_active,
    )
    db.add(row)
    log_action(db, "wa_creado", row.phone, row.name, actor=admin.email)
    db.commit()
    return {"id": row.id}


@router.put("/whatsapp-admins/{wa_id}")
def update_whatsapp_admin(
    wa_id: int,
    payload: AdminWhatsappIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.get(AdminWhatsapp, wa_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Contacto WhatsApp no encontrado")
    row.name = payload.name.strip()
    row.phone = payload.phone.strip()
    row.is_active = payload.is_active
    log_action(db, "wa_editado", row.phone, f"activa={row.is_active}", actor=admin.email)
    db.commit()
    return {"ok": True}


@router.delete("/whatsapp-admins/{wa_id}")
def delete_whatsapp_admin(
    wa_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.get(AdminWhatsapp, wa_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Contacto WhatsApp no encontrado")
    log_action(db, "wa_eliminado", row.phone, row.name, actor=admin.email)
    db.delete(row)
    db.commit()
    return {"ok": True}


class EmailTemplateUpdateIn(BaseModel):
    enabled: bool
    send_html: bool
    subject: str = Field(min_length=2, max_length=180)
    body_text: str = Field(min_length=2, max_length=4000)


@router.get("/emails")
def list_email_templates(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    mailer.ensure_default_templates(db)
    rows = db.scalars(select(EmailTemplate).order_by(EmailTemplate.id)).all()
    return {
        "smtp_configured": mailer.enabled(),
        "items": [
            {
                "key": r.key,
                "name": r.name,
                "description": r.description,
                "enabled": bool(r.enabled),
                "send_html": bool(r.send_html),
                "subject": r.subject,
                "body_text": r.body_text,
                "placeholders": r.placeholders,
                "updated_at": _iso(r.updated_at),
            }
            for r in rows
        ],
    }


@router.put("/emails/{key}")
def update_email_template(
    key: str,
    payload: EmailTemplateUpdateIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    row = db.scalar(select(EmailTemplate).where(EmailTemplate.key == key))
    if row is None:
        raise HTTPException(status_code=404, detail="Plantilla de correo no encontrada")
    row.enabled = payload.enabled
    row.send_html = payload.send_html
    row.subject = payload.subject.strip()
    row.body_text = payload.body_text.strip()
    row.updated_at = datetime.utcnow()
    log_action(
        db,
        "correo_editado",
        row.key,
        f"enabled={row.enabled}, html={row.send_html}",
        actor=admin.email,
    )
    db.commit()
    return {"ok": True}


@router.post("/emails/{key}/reset")
def reset_email_template(
    key: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    default = mailer.DEFAULT_TEMPLATES.get(key)
    if default is None:
        raise HTTPException(status_code=404, detail="Plantilla por defecto no encontrada")
    row = db.scalar(select(EmailTemplate).where(EmailTemplate.key == key))
    if row is None:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    row.enabled = default["enabled"]
    row.send_html = default["send_html"]
    row.subject = default["subject"]
    row.body_text = default["body_text"]
    row.updated_at = datetime.utcnow()
    log_action(db, "correo_restaurado", row.key, "", actor=admin.email)
    db.commit()
    return {"ok": True}


@router.post("/emails/{key}/test")
def test_email_template(
    key: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    if not mailer.enabled():
        raise HTTPException(status_code=503, detail="SMTP no configurado en el servidor")
    row = db.scalar(select(EmailTemplate).where(EmailTemplate.key == key))
    if row is None:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    sample = mailer._SafeDict({
        "plan": "10 GB mensual",
        "price_cup": 500,
        "traffic_gb": 10,
        "expires": "2026-01-15 12:00",
        "reason": "Captura ilegible",
        "motivo_bloque": "\nMotivo: Captura ilegible",
        "email": admin.email,
        "contact": "+53 50000000",
        "note": "Prueba desde Admin",
        "code": "482910",
        "expires_minutes": 15,
        "brand": mailer.BRAND,
    })
    subject = f"[PRUEBA] {row.subject.format_map(sample)}"
    text = row.body_text.format_map(sample)
    html = mailer._render_brand_html(subject, text, highlight_code="482910" if key == "password_change_code" else None) if row.send_html else None
    sent = mailer.send(admin.email, subject, text, wait=True, html=html)
    if not sent:
        raise HTTPException(status_code=502, detail="No se pudo enviar el correo de prueba")
    return {"ok": True, "to": admin.email}


@router.put("/payment-settings")
def update_payment_settings(
    payload: PaymentSettingsIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cfg = _get_payment_settings(db)
    cfg.proof_method_enabled = payload.proof_method_enabled
    cfg.whatsapp_method_enabled = payload.whatsapp_method_enabled
    cfg.updated_at = datetime.utcnow()
    log_action(
        db,
        "pagos_modos",
        "payment_settings",
        f"comprobante={cfg.proof_method_enabled}, whatsapp={cfg.whatsapp_method_enabled}",
        actor=admin.email,
    )
    db.commit()
    return {"ok": True}


@router.put("/system/settings")
def update_system_settings(
    payload: SystemSettingsIn,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    sys_cfg = _get_system_settings(db)
    sys_cfg.login_enabled = payload.login_enabled
    sys_cfg.register_enabled = payload.register_enabled
    sys_cfg.maintenance_mode = payload.maintenance_mode
    sys_cfg.turnstile_login_enabled = payload.turnstile_login_enabled
    sys_cfg.turnstile_register_enabled = payload.turnstile_register_enabled
    sys_cfg.maintenance_message = payload.maintenance_message.strip()
    sys_cfg.latest_version_code = payload.latest_version_code
    sys_cfg.latest_version_name = payload.latest_version_name.strip()
    sys_cfg.min_supported_version_code = min(payload.min_supported_version_code, payload.latest_version_code)
    sys_cfg.apk_download_url = payload.apk_download_url.strip()
    sys_cfg.release_notes = payload.release_notes.strip()
    sys_cfg.updated_at = datetime.utcnow()
    log_action(
        db,
        "sistema_ajustes",
        "system_settings",
        f"login={sys_cfg.login_enabled}, reg={sys_cfg.register_enabled}, mant={sys_cfg.maintenance_mode}",
        actor=admin.email,
    )
    db.commit()
    return {"ok": True}
