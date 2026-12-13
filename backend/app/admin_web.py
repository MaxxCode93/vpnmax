"""Panel de administración de VPN Max (UI propia, HTML generado aquí).

Decisiones de diseño:
- Sin dependencias ni build de frontend: HTML + CSS + un poco de JS inline.
- Tema "aurora nocturna" compartido con la app (menta/cian/violeta sobre azul noche).
- Cada cliente es una tarjeta con barra de cuota, chips de dispositivo y acciones
  agrupadas; buscador instantáneo y avisos de resultado.
- Autenticación: contraseña argon2id en `/opt/vpnmax/admin.hash` y cookie firmada.
"""
import base64
import html
import json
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

CSS = """
:root{color-scheme:dark;
  --void:#04060d;--night:#070b16;--deep:#0c1526;--surface:#111d31;--line:#1e2c44;
  --mint:#4fe3c1;--cyan:#38bdf8;--violet:#9b7bff;--rose:#ff7ab6;--amber:#ffc46b;--danger:#ff6b6b;
  --text:#f3f7ff;--muted:#93a4c2;}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;font:14px/1.55 ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif;
  color:var(--text);background:
   radial-gradient(1200px 600px at 12% -10%,rgba(155,123,255,.30),transparent 70%),
   radial-gradient(900px 500px at 92% 4%,rgba(56,189,248,.18),transparent 70%),
   radial-gradient(900px 700px at 60% 115%,rgba(79,227,193,.16),transparent 70%),
   linear-gradient(180deg,var(--void),var(--night) 40%,#08101d 75%,var(--void));}
a{color:var(--mint);text-decoration:none}
header{display:flex;align-items:center;gap:18px;padding:20px 26px;
  border-bottom:1px solid rgba(30,44,68,.8);backdrop-filter:blur(6px);position:sticky;top:0;z-index:5;
  background:linear-gradient(180deg,rgba(7,11,22,.92),rgba(7,11,22,.55))}
.brand{display:flex;align-items:center;gap:10px;font-weight:900;letter-spacing:2.5px;font-size:15px}
.dot{width:9px;height:9px;border-radius:50%;background:var(--mint);box-shadow:0 0 16px var(--mint)}
.tag{font-size:10px;letter-spacing:1.6px;color:var(--muted);text-transform:uppercase}
main{padding:26px;max-width:1240px;margin:0 auto}
.btn{cursor:pointer;border:0;border-radius:12px;padding:9px 14px;font-weight:700;font-size:12.5px;
  background:linear-gradient(135deg,var(--mint),var(--cyan));color:#03110e;
  box-shadow:0 10px 26px -14px rgba(79,227,193,.9);transition:transform .12s ease,filter .12s ease}
.btn:hover{filter:brightness(1.08);transform:translateY(-1px)}
.btn.ghost{background:rgba(30,44,68,.65);color:var(--text);box-shadow:none;border:1px solid rgba(56,189,248,.16)}
.btn.warn{background:linear-gradient(135deg,rgba(255,107,107,.9),rgba(255,122,182,.9));color:#1a0508}
.btn.tiny{padding:6px 10px;font-size:11.5px;border-radius:10px}
input,select{font:inherit;font-size:13px;color:var(--text);background:rgba(12,21,38,.85);
  border:1px solid rgba(30,44,68,.95);border-radius:12px;padding:9px 11px;outline:0;transition:border-color .15s,box-shadow .15s}
input:focus,select:focus{border-color:var(--mint);box-shadow:0 0 0 3px rgba(79,227,193,.13)}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-bottom:22px}
.stat{padding:16px 18px;border-radius:20px;border:1px solid rgba(30,44,68,.9);
  background:linear-gradient(160deg,rgba(17,29,49,.92),rgba(12,21,38,.92))}
.stat b{display:block;font-size:26px;font-weight:900;letter-spacing:-.5px}
.stat span{font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(430px,1fr));gap:16px}
.card{border-radius:24px;padding:18px;border:1px solid rgba(30,44,68,.95);
  background:linear-gradient(165deg,rgba(17,29,49,.96),rgba(9,15,27,.96));
  box-shadow:0 24px 60px -40px #000;transition:border-color .18s,transform .18s}
.card:hover{border-color:rgba(79,227,193,.35)}
.who{display:flex;gap:12px;align-items:center;margin-bottom:12px}
.avatar{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:13px;
  background:linear-gradient(135deg,rgba(155,123,255,.35),rgba(56,189,248,.25));border:1px solid rgba(155,123,255,.4)}
.mail{font-weight:700;font-size:14px;letter-spacing:.2px}
.small{font-size:11px;color:var(--muted)}
.badge{display:inline-flex;align-items:center;gap:6px;border-radius:999px;padding:4px 10px;font-size:10.5px;
  letter-spacing:1.1px;text-transform:uppercase;font-weight:800}
.badge.ok{background:rgba(79,227,193,.14);color:var(--mint);border:1px solid rgba(79,227,193,.4)}
.badge.inf{background:rgba(155,123,255,.16);color:var(--violet);border:1px solid rgba(155,123,255,.45)}
.badge.off{background:rgba(255,107,107,.12);color:var(--danger);border:1px solid rgba(255,107,107,.35)}
.bar{height:6px;border-radius:999px;background:rgba(30,44,68,.9);overflow:hidden;margin:12px 0 8px}
.bar>i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--mint),var(--cyan),var(--violet))}
.chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.chip{display:inline-flex;align-items:center;gap:6px;padding:5px 9px;border-radius:10px;font-size:11px;
  background:rgba(30,44,68,.7);border:1px solid rgba(56,189,248,.18);color:var(--muted)}
.chip form{margin:0}
.chip button{all:unset;cursor:pointer;color:var(--rose);font-size:10.5px;letter-spacing:.6px}
.act{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
.form-inline{display:flex;gap:6px;align-items:center;margin:0}
hr{border:0;border-top:1px solid rgba(30,44,68,.8);margin:14px 0}
.toast{margin-bottom:16px;padding:12px 16px;border-radius:14px;font-size:12.5px;
  background:rgba(79,227,193,.12);border:1px solid rgba(79,227,193,.4);color:var(--mint)}
.toast.bad{background:rgba(255,107,107,.12);border-color:rgba(255,107,107,.4);color:var(--danger)}
.login{max-width:430px;margin:8vh auto 0;padding:26px;border-radius:26px;
  background:linear-gradient(170deg,rgba(17,29,49,.97),rgba(7,11,22,.97));
  border:1px solid rgba(79,227,193,.22);box-shadow:0 50px 120px -60px #000}
.login h1{margin:0 0 4px;font-size:26px;font-weight:900;letter-spacing:-.4px}
.login p{margin:0 0 22px;color:var(--muted);font-size:12px}
.stack{display:flex;flex-direction:column;gap:12px}
.stack input{width:100%}
.foot{margin:22px 0 0;font-size:11px;color:var(--muted);text-align:center}
@media(max-width:640px){main{padding:16px}.grid{grid-template-columns:1fr}header{padding:14px 16px}}
"""

JS = """
document.getElementById('q')?.addEventListener('input', e => {
  const needle = e.target.value.trim().toLowerCase();
  document.querySelectorAll('.card').forEach(card => {
    const mail = card.dataset.email || '';
    card.style.display = mail.includes(needle) ? '' : 'none';
  });
});
document.querySelectorAll('form').forEach(f => {
  f.addEventListener('submit', () => {
    const b = f.querySelector('button');
    if (b) { b.disabled = true; setTimeout(() => b.disabled = false, 1400); }
  });
});
"""


# ---------------------------------------------------------------- autenticación

def _admin_hash() -> str:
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


FLASH = "vpnmax_flash"


def _redirect(aviso: str | None = None, mal: bool = False) -> RedirectResponse:
    """Aviso del resultado en una cookie de un solo uso: la URL queda limpia."""
    response = RedirectResponse("/admin", status_code=303)
    if aviso:
        payload = base64.urlsafe_b64encode(
            json.dumps({"m": aviso, "bad": mal}).encode()
        ).decode()
        response.set_cookie(FLASH, payload, max_age=120, httponly=True, samesite="strict")
    return response


def _take_flash(request: Request) -> tuple[str | None, bool]:
    raw = request.cookies.get(FLASH)
    if not raw:
        return None, False
    try:
        data = json.loads(base64.urlsafe_b64decode(raw.encode()).decode())
        return str(data.get("m")), bool(data.get("bad"))
    except Exception:
        return None, False


# ------------------------------------------------------------------- utilidades

def _esc(value: object) -> str:
    return html.escape(str(value if value is not None else ""))


def _gb(value: float | int | None) -> str:
    if value is None:
        return "—"
    return f"{value:.2f} GB" if value < 10 else f"{value:.0f} GB"


def _page(title: str, body: str, extra: str = "") -> Response:
    return Response(
        content=f"""<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>VPN Max · {_esc(title)}</title><style>{CSS}</style></head>
<body><header>
  <div class="brand"><span class="dot"></span>VPN MAX<span class="tag">admin</span></div>
  {extra}
</header><main>{body}</main><script>{JS}</script></body></html>""",
        media_type="text/html",
        headers={
            "Content-Security-Policy": (
                "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
                "form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
            ),
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
            "X-Robots-Tag": "noindex, nofollow",
            "Cache-Control": "no-store",
        },
    )


def _login_page(aviso: str | None = None, mal: bool = False) -> Response:
    banner = f'<div class="toast{" bad" if mal else ""}">{_esc(aviso)}</div>' if aviso else ""
    return _page(
        "entrar",
        f"""{banner}
<div class="login">
  <h1>Panel de control</h1>
  <p>Clientes, planes y cuotas de tu VPN.</p>
  <form class="stack" method="post" action="/admin/login">
    <input type="text" name="usuario" value="admin" placeholder="usuario" autocomplete="username">
    <input type="password" name="clave" placeholder="contraseña" autocomplete="current-password" required>
    <button class="btn">Entrar</button>
  </form>

</div>""",
    )


def _logout() -> str:
    return '<form method="post" action="/admin/logout" style="margin:0"><button class="btn ghost tiny">Salir</button></form>'


# --------------------------------------------------------------------- tarjetas

def _quota_bar(sub: Subscription) -> str:
    if sub.unlimited:
        return '<div class="bar"><i style="width:100%"></i></div>'
    total = max(1, sub.traffic_gb)
    used_gb = sub.traffic_used_bytes / 1024**3
    pct = min(100.0, 100.0 * used_gb / total)
    return f'<div class="bar"><i style="width:{pct:.1f}%"></i></div>'


def _user_card(user: User, sub: Subscription | None, plan: Plan | None, plans: list[Plan],
               devices: list[Device]) -> str:
    data = summary(sub)
    chips_devices = []
    for device in devices:
        estado = "revocado" if device.revoked_at else "activo"
        chips_devices.append(
            f'<span class="chip">{_esc(device.name)} · {_esc(device.wg_ip or "sin IP")} · {estado}'
            f'<form method="post" action="/admin/devices/{device.id}/revoke" style="margin:0">'
            f'<button title="revocar">{"" if device.revoked_at else "revocar"}</button></form></span>'
        )
    chips = "".join(chips_devices) or '<span class="small">sin dispositivos aún</span>'

    if sub and sub.unlimited:
        badge = '<span class="badge inf">ilimitado</span>'
        detalle = f'usado {_gb(data["used_gb"])} · sin vencimiento'
    elif sub:
        badge = f'<span class="badge ok">{_esc(plan.name if plan else "plan")}</span>'
        detalle = f'restante {_gb(data["remaining_gb"])} · vence {_esc(data["expires_at"])}'
    else:
        badge = '<span class="badge off">sin plan</span>'
        detalle = "pendiente de pago o vencido"

    plan_options = "".join(
        f'<option value="{p.id}">{_esc(p.name)} · {p.price_cup} CUP</option>' for p in plans
    )
    initial = _esc(user.email.split("@")[0][:2].upper())

    return f"""<article class="card" data-email="{_esc(user.email.lower())}">
  <div class="who">
    <div class="avatar">{initial}</div>
    <div>
      <div class="mail">{_esc(user.email)}</div>
      <div class="small">#{user.id} · alta {_esc(user.created_at.date())}</div>
    </div>
    <div style="margin-left:auto">{badge}</div>
  </div>
  {_quota_bar(sub) if sub else '<div class="bar"><i style="width:0%"></i></div>'}
  <div class="small">{detalle}</div>
  <div class="chips">{chips}</div>
  <hr>
  <div class="act">
    <form class="form-inline" method="post" action="/admin/users/{user.id}/grant">
      <select name="plan_id">{plan_options}</select>
      <select name="modo"><option value="sumar">sumar</option><option value="nuevo">nuevo</option></select>
      <button class="btn tiny">Dar plan</button>
    </form>
    <form class="form-inline" method="post" action="/admin/users/{user.id}/extend">
      <input type="number" name="days" value="30" min="1" max="365" style="width:74px">
      <button class="btn ghost tiny">+ días</button>
    </form>
    <form class="form-inline" method="post" action="/admin/users/{user.id}/unlimited">
      <button class="btn ghost tiny">{'quitar ilimitado' if sub and sub.unlimited else 'ilimitado'}</button>
    </form>
    <form class="form-inline" method="post" action="/admin/users/{user.id}/cut">
      <button class="btn ghost tiny">cortar</button>
    </form>
  </div>
  <div class="act">
    <form class="form-inline" method="post" action="/admin/users/{user.id}/password">
      <input type="password" name="password" placeholder="nueva clave" minlength="8" required style="width:150px">
      <button class="btn ghost tiny">cambiar</button>
    </form>
    <form class="form-inline" method="post" action="/admin/users/{user.id}/delete">
      <input type="text" name="confirmar" placeholder="BORRAR" required style="width:92px">
      <button class="btn warn tiny">eliminar</button>
    </form>
  </div>
</article>"""


@router.get("")
def index(request: Request, db: Session = Depends(get_db)):
    aviso, mal = _take_flash(request)
    if not _session_ok(request):
        return _login_page(aviso, mal)

    plans = db.scalars(select(Plan).where(Plan.is_active.is_(True))).all()
    users = db.scalars(select(User).order_by(User.id.desc())).all()

    devices_by_user: dict[int, list[Device]] = {}
    for device in db.scalars(select(Device)).all():
        devices_by_user.setdefault(device.user_id, []).append(device)

    cards = []
    con_plan = ilimitados = 0
    for user in users:
        sub = active_subscription(db, user)
        plan = db.get(Plan, sub.plan_id) if sub else None
        if sub:
            con_plan += 1
            if sub.unlimited:
                ilimitados += 1
        cards.append(_user_card(user, sub, plan, plans, devices_by_user.get(user.id, [])))

    total_devices = db.scalar(select(func.count()).select_from(Device)) or 0
    tarifa_min = min((p.price_cup for p in plans), default=0)

    banner = f'<div class="toast{" bad" if mal else ""}">{_esc(aviso)}</div>' if aviso else ""
    body = f"""{banner}
<section class="stats">
  <div class="stat"><span>cuentas</span><b>{len(users)}</b></div>
  <div class="stat"><span>con plan activo</span><b>{con_plan}</b></div>
  <div class="stat"><span>ilimitados</span><b>{ilimitados}</b></div>
  <div class="stat"><span>dispositivos</span><b>{total_devices}</b></div>
  <div class="stat"><span>planes</span><b>{len(plans)}</b></div>
  <div class="stat"><span>tarifa mínima</span><b>{tarifa_min} CUP</b></div>
</section>

<form method="post" action="/admin/users/create" class="act" style="margin:0 0 18px">
  <input type="email" name="email" placeholder="correo del cliente" required style="min-width:240px">
  <input type="password" name="password" placeholder="clave inicial (8+)" minlength="8" required>
  <input type="text" name="nota" placeholder="nota (opcional)">
  <button class="btn">Crear cuenta</button>
  <input id="q" type="search" placeholder="buscar por correo…" style="margin-left:auto;min-width:200px">
</form>

<section class="grid">{''.join(cards) or '<div class="card">Todavía no hay cuentas.</div>'}</section>"""

    response = _page("panel", body, _logout())
    if aviso:  # se muestra una vez y se borra
        response.delete_cookie(FLASH)
    return response


# --------------------------------------------------------------------- acciones

@router.post("/login")
def login(request: Request, usuario: str = Form(""), clave: str = Form("")):
    client = request.client.host if request.client else "desconocido"
    key = key_for("admin", usuario, client)

    espera = limiter.remaining_lock(key)
    if espera:
        return _login_page(
            f"Demasiados intentos desde esta conexión. Espera {espera // 60 + 1} minuto(s).", mal=True
        )

    if usuario.strip().lower() != settings().admin_username or not _check_password(clave):
        bloqueo = limiter.register_failure(key)
        if bloqueo:
            return _login_page(
                f"Acceso bloqueado {bloqueo // 60} minutos por intentos fallidos.", mal=True
            )
        return _login_page("Usuario o contraseña incorrectos.", mal=True)

    limiter.register_success(key)
    exp = datetime.now(timezone.utc) + timedelta(hours=SESSION_HOURS)
    token = jwt.encode(
        {"sub": settings().admin_username, "typ": "admin", "exp": exp},
        settings().jwt_secret,
        algorithm=settings().jwt_algorithm,
    )
    response = _redirect("Bienvenido de nuevo.")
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
        return _redirect()
    email = email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        return _redirect("Ese correo ya existe.", mal=True)
    if len(password) < 8:
        return _redirect("La contraseña necesita 8 caracteres o más.", mal=True)

    db.add(User(email=email, password_hash=hash_password(password)))
    db.commit()
    return _redirect(f"Cuenta creada: {email}")


@router.post("/users/{user_id}/grant")
def grant_plan(
    request: Request,
    user_id: int,
    plan_id: int = Form(...),
    modo: str = Form("sumar"),
    db: Session = Depends(get_db),
):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    plan = db.get(Plan, plan_id)
    if user is None or plan is None:
        return _redirect("Usuario o plan inexistente.", mal=True)

    if modo == "nuevo":
        current = active_subscription(db, user)
        if current is not None:
            current.is_active = False
            db.commit()
    sub = grant(db, user, plan)
    return _redirect(
        f"{user.email}: {plan.name} (modo {modo}) → {sub.traffic_gb} GB, vence "
        f"{sub.expires_at.date()}"
    )


@router.post("/users/{user_id}/extend")
def extend_plan(request: Request, user_id: int, days: int = Form(30), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect("Usuario inexistente.", mal=True)
    try:
        sub = extend(db, user, max(1, min(days, 365)))
    except ValueError as exc:
        return _redirect(str(exc), mal=True)
    return _redirect(f"{user.email}: ahora vence {sub.expires_at.date()}")


@router.post("/users/{user_id}/cut")
def cut_plan(request: Request, user_id: int, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect("Usuario inexistente.", mal=True)
    cut(db, user)
    return _redirect(f"{user.email}: acceso cortado")


@router.post("/users/{user_id}/unlimited")
def toggle_unlimited(request: Request, user_id: int, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect("Usuario inexistente.", mal=True)
    actual = active_subscription(db, user)
    activar = not (actual is not None and actual.unlimited)
    try:
        sub = set_unlimited(db, user, activar)
    except ValueError as exc:
        return _redirect(str(exc), mal=True)
    return _redirect(
        f"{user.email}: " + ("plan ILIMITADO sin cuota ni vencimiento" if sub.unlimited else "vuelve a plan normal")
    )


@router.post("/users/{user_id}/password")
def change_password(
    request: Request,
    user_id: int,
    password: str = Form(...),
    db: Session = Depends(get_db),
):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None or len(password) < 8:
        return _redirect("No se pudo cambiar la contraseña.", mal=True)
    user.password_hash = hash_password(password)
    db.commit()
    return _redirect(f"{user.email}: contraseña actualizada")


@router.post("/users/{user_id}/delete")
def delete_user(
    request: Request,
    user_id: int,
    confirmar: str = Form(""),
    db: Session = Depends(get_db),
):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect()
    if confirmar.strip().upper() != "BORRAR":
        return _redirect("Escribe BORRAR para confirmar la eliminación.", mal=True)

    for device in db.scalars(select(Device).where(Device.user_id == user_id)).all():
        db.delete(device)
    for sub in db.scalars(select(Subscription).where(Subscription.user_id == user_id)).all():
        db.delete(sub)
    db.delete(user)
    db.commit()
    return _redirect(f"Cuenta eliminada: {user.email}")


@router.post("/devices/{device_id}/revoke")
def revoke_device(request: Request, device_id: int, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    device = db.get(Device, device_id)
    if device is not None:
        device.revoked_at = datetime.utcnow()
        db.commit()
    return _redirect("Dispositivo revocado.")
