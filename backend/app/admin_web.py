"""Mini panel de administración de VPN Max.

Se sirve desde la propia API (nginx ya publica el 8443 con HTTPS), así que no
hay proceso ni puerto nuevo. Autenticación: contraseña argon2id guardada en el
`.env` (`ADMIN_PASSWORD_HASH`) y cookie de sesión firmada con el `JWT_SECRET`
(12 h). Todo el HTML se genera aquí: cero dependencias extra.
"""
import html
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import Device, Plan, Subscription, User
from .ratelimit import key_for, limiter
from .security import hash_password
from .subscriptions import active_subscription, cut, extend, grant, set_unlimited, summary

router = APIRouter(prefix="/admin", tags=["admin"])
_hasher = PasswordHasher()
COOKIE = "vpnmax_admin"
SESSION_HOURS = 12


# ---------------------------------------------------------------- autenticación

def _admin_hash() -> str:
    """El hash argon2 vive en un fichero (600) para que `$` no se pelee con Compose."""
    cfg = settings()
    if cfg.admin_password_hash:
        return cfg.admin_password_hash.strip()
    try:
        with open(cfg.admin_password_file, encoding="utf-8") as fh:
            return fh.read().strip()
    except OSError:
        return ""


def _check_password(password: str) -> bool:
    hashed = _admin_hash()
    if not hashed:
        return False
    try:
        return _hasher.verify(hashed, password)
    except VerifyMismatchError:
        return False


def _session_ok(request: Request) -> bool:
    token = request.cookies.get(COOKIE)
    if not token:
        return False
    try:
        claims = jwt.decode(token, settings().jwt_secret, algorithms=[settings().jwt_algorithm])
    except Exception:
        return False
    return claims.get("typ") == "admin" and claims.get("sub") == settings().admin_username


def _require(request: Request) -> None:
    if not _session_ok(request):
        raise HTTPException(status_code=303, headers={"Location": "/admin"})


# ------------------------------------------------------------------- utilidades

def _gb(value: int | None) -> str:
    return f"{value / 1024**3:.2f} GB" if value else "0 GB"


def _esc(value: object) -> str:
    return html.escape(str(value if value is not None else ""))


def _page(title: str, body: str, extra: str = "") -> Response:
    return Response(
        content=f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VPN Max · {_esc(title)}</title>
<style>
:root {{ color-scheme: dark; }}
body {{ margin:0; font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif; background:#0b0f1a; color:#f8fafc; }}
header {{ display:flex; gap:16px; align-items:center; padding:14px 20px; background:#111827; border-bottom:1px solid #1f2937; }}
h1 {{ font-size:15px; letter-spacing:.08em; margin:0; }}
main {{ padding:20px; max-width:1100px; }}
table {{ width:100%; border-collapse:collapse; font-size:13px; }}
th, td {{ text-align:left; padding:8px 10px; border-bottom:1px solid #1f2937; }}
th {{ color:#94a3b8; font-weight:600; }}
input, select, button {{ font:inherit; padding:7px 10px; border-radius:8px; border:1px solid #334155; background:#0f172a; color:#f8fafc; }}
button {{ cursor:pointer; background:#22d3ee; color:#04121a; border:0; font-weight:600; }}
button.ghost {{ background:#1f2937; color:#f8fafc; }}
form {{ display:flex; gap:6px; flex-wrap:wrap; margin:6px 0; align-items:center; }}
.card {{ background:#0f172a; border:1px solid #1f2937; border-radius:14px; padding:16px; margin-bottom:18px; }}
.muted {{ color:#94a3b8; }}
.bad {{ color:#f87171; }}
.good {{ color:#34d399; }}
a {{ color:#22d3ee; }}
</style></head><body>
<header><h1>VPN MAX · {_esc(title)}</h1>{extra}</header>
<main>{body}</main></body></html>""",
        media_type="text/html",
        headers={
            "Content-Security-Policy": (
                "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; "
                "base-uri 'none'; frame-ancestors 'none'"
            ),
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Robots-Tag": "noindex, nofollow",
            "Cache-Control": "no-store",
        },
    )


def _login_page() -> Response:
    return _page(
        "entrar",
        """<div class="card">
<form method="post" action="/admin/login">
  <input type="text" name="usuario" placeholder="usuario" value="admin" autocomplete="username">
  <input type="password" name="clave" placeholder="contraseña" autocomplete="current-password" required>
  <button type="submit">Entrar</button>
</form>
<p class="muted">Panel privado de administración. Acceso restringido.</p></div>""",
    )


def _logout_btn() -> str:
    return '<form method="post" action="/admin/logout" style="margin:0"><button class="ghost">Salir</button></form>'


# ------------------------------------------------------------------- dashboard

def _user_rows(db: Session) -> str:
    plans = db.scalars(select(Plan).where(Plan.is_active.is_(True))).all()
    plan_form = "".join(
        f'<option value="{p.id}">{_esc(p.name)} · {p.traffic_gb} GB · {p.price_cup} CUP</option>'
        for p in plans
    )
    rows = []
    users = db.scalars(select(User).order_by(User.id.desc())).all()
    for user in users:
        sub = active_subscription(db, user)
        plan = db.get(Plan, sub.plan_id) if sub else None
        data = summary(sub)
        devices = db.scalars(select(Device).where(Device.user_id == user.id)).all()
        dev_lines = "".join(
            f'<div class="muted">{_esc(d.name)} · {_esc(d.wg_ip or "sin IP")} · '
            f'{"revocado" if d.revoked_at else "activo"} '
            f'<form method="post" action="/admin/devices/{d.id}/revoke" style="display:inline">'
            f'<button class="ghost">revocar</button></form></div>'
            for d in devices
        ) or '<div class="muted">sin dispositivos</div>'

        if sub and sub.unlimited:
            estado = (
                '<span class="good">ILIMITADO</span> · sin cuota ni vencimiento '
                f'· usado {data["used_gb"]} GB'
            )
        elif sub:
            estado = (
                f'<span class="good">{_esc(plan.name)}</span> · restante <b>{data["remaining_gb"]}</b> GB '
                f'· usado {data["used_gb"]} GB · vence {_esc(data["expires_at"])}'
            )
        else:
            estado = '<span class="bad">sin plan activo</span>'


        rows.append(
            f"""<tr>
<td><b>{_esc(user.email)}</b><div class="muted">#{user.id} · {_esc(user.created_at.date())}</div></td>
<td>{estado}<div class="muted">{dev_lines}</div></td>
<td>
<form method="post" action="/admin/users/{user.id}/grant">
  <select name="plan_id">{plan_form}</select>
  <select name="modo"><option value="sumar">sumar</option><option value="nuevo">nuevo</option></select>
  <button>Dar plan</button>
</form>
<form method="post" action="/admin/users/{user.id}/extend">
  <input type="number" name="days" value="30" min="1" max="365" style="width:80px">
  <button class="ghost">+ días</button>
</form>
<form method="post" action="/admin/users/{user.id}/unlimited">
  <button class="ghost">{'Quitar ilimitado' if sub and sub.unlimited else 'Ilimitado'}</button>
</form>
<form method="post" action="/admin/users/{user.id}/cut"><button class="ghost">Cortar</button></form>
<form method="post" action="/admin/users/{user.id}/password">
  <input type="password" name="password" placeholder="nueva clave" minlength="8" required>
  <button class="ghost">Cambiar clave</button>
</form>
<form method="post" action="/admin/users/{user.id}/delete">
  <input type="text" name="confirmar" placeholder="escribe BORRAR" required style="width:110px">
  <button class="ghost">Eliminar</button>
</form>
</td></tr>"""
        )
    if not rows:
        return '<div class="card">Todavía no hay usuarios. Crea el primero arriba.</div>'
    return (
        "<table><thead><tr><th>Cuenta</th><th>Suscripción y dispositivos</th>"
        "<th>Acciones</th></tr></thead><tbody>" + "".join(rows) + "</tbody></table>"
    )


@router.get("")
def index(request: Request, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _login_page()

    total_users = db.scalar(select(func.count()).select_from(User)) or 0
    total_devices = db.scalar(select(func.count()).select_from(Device)) or 0
    total_subs = db.scalar(select(func.count()).select_from(Subscription)) or 0

    body = f"""
<div class="card">
<form method="post" action="/admin/users/create">
  <input type="email" name="email" placeholder="correo del cliente" required>
  <input type="password" name="password" placeholder="contraseña inicial (8+)" minlength="8" required>
  <input type="text" name="nota" placeholder="nota (opcional)">
  <button>Crear cuenta</button>
</form>
<p class="muted">{total_users} cuentas · {total_subs} suscripciones · {total_devices} dispositivos</p>
</div>
{_user_rows(db)}"""
    return _page("panel", body, _logout_btn())


# ------------------------------------------------------------------- acciones

@router.post("/login")
def login(request: Request, usuario: str = Form(""), clave: str = Form("")):
    client = request.client.host if request.client else "desconocido"
    key = key_for("admin", usuario, client)

    espera = limiter.remaining_lock(key)
    if espera:
        return _page(
            "entrar",
            '<div class="card bad">Demasiados intentos fallidos desde esta conexión. '
            f'Espera {espera // 60 + 1} minuto(s) e inténtalo otra vez.</div>',
        )

    if usuario.strip().lower() != settings().admin_username or not _check_password(clave):
        bloqueo = limiter.register_failure(key)
        texto = "Usuario o contraseña incorrectos."
        if bloqueo:
            texto = f"Demasiados intentos fallidos: acceso bloqueado {bloqueo // 60} minutos."
        return _page("entrar", f'<div class="card bad">{_esc(texto)}</div>')

    limiter.register_success(key)

    exp = datetime.now(timezone.utc) + timedelta(hours=SESSION_HOURS)
    token = jwt.encode(
        {"sub": settings().admin_username, "typ": "admin", "exp": exp},
        settings().jwt_secret,
        algorithm=settings().jwt_algorithm,
    )
    response = RedirectResponse("/admin", status_code=303)
    response.set_cookie(COOKIE, token, max_age=SESSION_HOURS * 3600, httponly=True, samesite="strict")
    return response


@router.post("/logout")
def logout():
    response = RedirectResponse("/admin", status_code=303)
    response.delete_cookie(COOKIE)
    return response


@router.post("/users/create")
def create_user(
    request: Request,
    email: str = Form(...),
    password: str = Form(...),
    nota: str = Form(""),
    db: Session = Depends(get_db),
):
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    email = email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        return _page("panel", '<div class="card bad">Ese correo ya existe.</div>')
    if len(password) < 8:
        return _page("panel", '<div class="card bad">La contraseña necesita 8 caracteres o más.</div>')

    db.add(User(email=email, password_hash=hash_password(password)))
    db.commit()
    return RedirectResponse("/admin", status_code=303)


@router.post("/users/{user_id}/grant")
def grant_plan(
    request: Request,
    user_id: int,
    plan_id: int = Form(...),
    modo: str = Form("sumar"),
    db: Session = Depends(get_db),
):
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    user = db.get(User, user_id)
    plan = db.get(Plan, plan_id)
    if user is None or plan is None:
        return _page("panel", '<div class="card bad">Usuario o plan inexistente.</div>')

    if modo == "nuevo":
        current = active_subscription(db, user)
        if current is not None:
            current.is_active = False
            db.commit()
    grant(db, user, plan)
    return RedirectResponse("/admin", status_code=303)


@router.post("/users/{user_id}/extend")
def extend_plan(request: Request, user_id: int, days: int = Form(30), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    user = db.get(User, user_id)
    if user is None:
        return _page("panel", '<div class="card bad">Usuario inexistente.</div>')
    try:
        extend(db, user, max(1, min(days, 365)))
    except ValueError as exc:
        return _page("panel", f'<div class="card bad">{_esc(exc)}</div>')
    return RedirectResponse("/admin", status_code=303)


@router.post("/users/{user_id}/cut")
def cut_plan(request: Request, user_id: int, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    user = db.get(User, user_id)
    if user is not None:
        cut(db, user)
    return RedirectResponse("/admin", status_code=303)


@router.post("/users/{user_id}/password")
def change_password(
    request: Request,
    user_id: int,
    password: str = Form(...),
    db: Session = Depends(get_db),
):
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    user = db.get(User, user_id)
    if user is None or len(password) < 8:
        return _page("panel", '<div class="card bad">No se pudo cambiar la contraseña.</div>')
    user.password_hash = hash_password(password)
    db.commit()
    return RedirectResponse("/admin", status_code=303)


@router.post("/users/{user_id}/delete")
def delete_user(
    request: Request,
    user_id: int,
    confirmar: str = Form(""),
    db: Session = Depends(get_db),
):
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    user = db.get(User, user_id)
    if user is None:
        return RedirectResponse("/admin", status_code=303)
    if confirmar.strip().upper() != "BORRAR":
        return _page("panel", '<div class="card bad">Escribe BORRAR para confirmar.</div>')

    for device in db.scalars(select(Device).where(Device.user_id == user_id)).all():
        db.delete(device)
    for sub in db.scalars(select(Subscription).where(Subscription.user_id == user_id)).all():
        db.delete(sub)
    db.delete(user)
    db.commit()
    return RedirectResponse("/admin", status_code=303)


@router.post("/devices/{device_id}/revoke")
def revoke_device(request: Request, device_id: int, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    device = db.get(Device, device_id)
    if device is not None:
        device.revoked_at = datetime.utcnow()
        db.commit()
    return RedirectResponse("/admin", status_code=303)


@router.post("/users/{user_id}/unlimited")
def toggle_unlimited(request: Request, user_id: int, db: Session = Depends(get_db)):
    """Da o quita el plan ilimitado (sin cuota y sin vencimiento)."""
    if not _session_ok(request):
        return RedirectResponse("/admin", status_code=303)
    user = db.get(User, user_id)
    if user is None:
        return _page("panel", '<div class="card bad">Usuario inexistente.</div>')

    actual = active_subscription(db, user)
    activar = not (actual is not None and actual.unlimited)
    try:
        set_unlimited(db, user, activar)
    except ValueError as exc:
        return _page("panel", f'<div class="card bad">{_esc(exc)}</div>')
    return RedirectResponse("/admin", status_code=303)
