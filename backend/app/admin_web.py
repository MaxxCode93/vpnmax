"""Panel de administración de VPN Max.

Secciones: Resumen · Solicitudes (compras desde la app) · Clientes · Planes · Actividad · Sistema.
Autenticación: contraseña argon2id en `/opt/vpnmax/admin.hash` y cookie firmada de 12 h
(SameSite=Strict, que además protege los formularios POST contra CSRF).
"""
import base64
import csv
import io
import json
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, Form, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import mailer, purchases as shop
from .admin_ui import (badge, cup, empty, esc, gb, hidden_back, ago, page, stamp, stat, status_badge, toast)
from .audit import log_action
from .config import settings
from .db import get_db
from .models import AuditLog, Device, Plan, PurchaseRequest, Subscription, User
from .ratelimit import key_for, limiter
from .security import hash_password
from .subscriptions import active_subscription, cut, extend, grant, set_unlimited, summary

router = APIRouter(prefix="/admin", tags=["admin"])
_hasher = PasswordHasher()
COOKIE = "vpnmax_admin"
FLASH = "vpnmax_flash"
SESSION_HOURS = 12
PAGE_SIZE = 40
BACK = {"/admin", "/admin/solicitudes", "/admin/clientes", "/admin/planes", "/admin/actividad", "/admin/sistema"}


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


def _redirect(aviso: str | None = None, mal: bool = False, to: str = "/admin") -> RedirectResponse:
    """Aviso del resultado en una cookie de un solo uso: la URL queda limpia."""
    response = RedirectResponse(to if to in BACK else "/admin", status_code=303)
    if aviso:
        payload = base64.urlsafe_b64encode(json.dumps({"m": aviso, "bad": mal}).encode()).decode()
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


def _pending_count(db: Session) -> int:
    return db.scalar(select(func.count()).select_from(PurchaseRequest)
                     .where(PurchaseRequest.status == shop.PENDING)) or 0


def _done(response: Response, aviso: str | None) -> Response:
    if aviso:
        response.delete_cookie(FLASH)
    return response


def _login_page(aviso: str | None = None, mal: bool = False) -> Response:
    return page("entrar", f"""{toast(aviso, mal)}
<div class="login"><h1>Panel de control</h1>
<p class="sub">Clientes, solicitudes, planes y cuotas de vpnmax.com</p>
<form class="stack" method="post" action="/admin/login">
<input type="text" name="usuario" value="admin" placeholder="usuario" autocomplete="username">
<input type="password" name="clave" placeholder="contraseña" autocomplete="current-password" required>
<button class="btn">Entrar</button></form></div>""", authed=False)



def _gate(request: Request):
    return None if _session_ok(request) else _login_page(*_take_flash(request))


# -------------------------------------------------------------------- datos

def _active_map(db: Session) -> dict[int, Subscription]:
    """Suscripción vigente de cada usuario, en una sola consulta."""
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


def _quota_bar(sub: Subscription | None) -> str:
    if sub is None:
        return '<div class="bar"><i style="width:0%"></i></div>'
    if sub.unlimited:
        return '<div class="bar"><i style="width:100%"></i></div>'
    used = sub.traffic_used_bytes / 1024**3
    pct = min(100.0, 100.0 * used / max(1, sub.traffic_gb))
    return f'<div class="bar{" low" if pct >= 85 else ""}"><i style="width:{pct:.1f}%"></i></div>'


def _plan_line(sub: Subscription | None, plan: Plan | None) -> tuple[str, str]:
    data = summary(sub)
    if sub and sub.unlimited:
        return badge("inf", "ilimitado"), f'usado {gb(data["used_gb"])} · sin vencimiento'
    if sub:
        return (badge("ok", plan.name if plan else "plan"),
                f'restante {gb(data["remaining_gb"])} de {gb(data["traffic_gb"])} · vence {esc(sub.expires_at.date())}')
    return badge("off", "sin plan"), "pendiente de compra o vencido"


# ----------------------------------------------------------------------- vistas

@router.get("")
def overview(request: Request, db: Session = Depends(get_db)):
    if (g := _gate(request)):
        return g
    aviso, mal = _take_flash(request)
    now = datetime.utcnow()
    users = db.scalars(select(User).order_by(User.id.desc())).all()
    actives = _active_map(db)
    pend = _pending_count(db)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

    new7 = sum(1 for u in users if u.created_at and u.created_at > now - timedelta(days=7))
    soon = [(u, s) for u in users if (s := actives.get(u.id)) and not s.unlimited
            and s.expires_at < now + timedelta(days=3)]
    unlimited = sum(1 for s in actives.values() if s.unlimited)
    suspended = sum(1 for u in users if not u.is_active)
    devices = db.scalar(select(func.count()).select_from(Device).where(Device.revoked_at.is_(None))) or 0
    rev_month = db.scalar(select(func.coalesce(func.sum(PurchaseRequest.price_cup), 0)).where(
        PurchaseRequest.status == shop.APPROVED, PurchaseRequest.resolved_at >= month_start)) or 0
    rev_total = db.scalar(select(func.coalesce(func.sum(PurchaseRequest.price_cup), 0)).where(
        PurchaseRequest.status == shop.APPROVED)) or 0
    used_total = sum(s.traffic_used_bytes for s in actives.values()) / 1024**3

    stats = "".join([
        stat("solicitudes pendientes", pend, "hot" if pend else ""),
        stat("cuentas", len(users)), stat("nuevas (7 días)", new7),
        stat("con plan activo", len(actives), "good"), stat("sin plan", len(users) - len(actives)),
        stat("vencen en 3 días", len(soon)), stat("ilimitados", unlimited), stat("suspendidas", suspended),
        stat("dispositivos activos", devices), stat("tráfico usado (activos)", gb(used_total)),
        stat("ingresos del mes", cup(rev_month), "good"), stat("ingresos totales", cup(rev_total)),
    ])

    pending_rows = db.scalars(select(PurchaseRequest).where(PurchaseRequest.status == shop.PENDING)
                              .order_by(PurchaseRequest.id).limit(5)).all()
    pend_html = "".join(
        f'<tr><td><b>{esc(r.user.email)}</b></td><td>{esc(r.plan_name)}</td><td>{cup(r.price_cup)}</td>'
        f'<td class="small">{ago(r.created_at)}</td><td><a href="/admin/solicitudes">gestionar →</a></td></tr>'
        for r in pending_rows
    )
    pend_block = (f'<div class="tbl"><table><tr><th>Usuario</th><th>Plan</th><th>Precio</th><th>Pedida</th><th></th></tr>'
                  f'{pend_html}</table></div>') if pending_rows else empty("No hay solicitudes pendientes.")

    soon_html = "".join(
        f'<tr><td>{esc(u.email)}</td><td>{esc(s.expires_at.date())}</td><td>{gb(summary(s)["remaining_gb"])}</td></tr>'
        for u, s in sorted(soon, key=lambda x: x[1].expires_at)[:8]
    )
    soon_block = (f'<div class="tbl"><table><tr><th>Usuario</th><th>Vence</th><th>Restante</th></tr>{soon_html}</table></div>'
                  if soon else empty("Nadie vence en los próximos 3 días."))

    top = sorted(((u, s) for u in users if (s := actives.get(u.id)) and not s.unlimited),
                 key=lambda x: x[1].traffic_used_bytes, reverse=True)[:5]
    top_html = "".join(
        f'<tr><td>{esc(u.email)}</td><td>{gb(s.traffic_used_bytes / 1024**3)}</td><td>{gb(s.traffic_gb)}</td></tr>' for u, s in top
    )
    top_block = (f'<div class="tbl"><table><tr><th>Usuario</th><th>Usado</th><th>Cuota</th></tr>{top_html}</table></div>'
                 if top else empty("Aún no hay consumo."))

    logs = db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(8)).all()
    log_html = "".join(
        f'<tr><td class="small">{ago(l.at)}</td><td>{esc(l.actor)}</td><td>{esc(l.action)}</td><td>{esc(l.target)}</td></tr>'
        for l in logs
    )
    log_block = (f'<div class="tbl"><table>{log_html}</table></div>' if logs else empty("Sin actividad todavía."))

    body = f"""{toast(aviso, mal)}<h1>Resumen</h1><p class="sub">Estado de vpnmax.com ahora mismo.</p>
<section class="stats">{stats}</section>
<h2>Solicitudes pendientes</h2>{pend_block}
<h2>Vencen pronto</h2>{soon_block}
<h2>Mayor consumo</h2>{top_block}
<h2>Última actividad</h2>{log_block}"""
    return _done(page("resumen", body, "resumen", pend), aviso)


@router.get("/solicitudes")
def requests_view(request: Request, db: Session = Depends(get_db)):
    if (g := _gate(request)):
        return g
    aviso, mal = _take_flash(request)
    pend = _pending_count(db)
    actives = _active_map(db)

    waiting = db.scalars(select(PurchaseRequest).where(PurchaseRequest.status == shop.PENDING)
                         .order_by(PurchaseRequest.id)).all()
    cards = []
    for r in waiting:
        sub = actives.get(r.user_id)
        estado = ("ya tiene plan activo: se SUMA" if sub else "sin plan activo: se crea uno nuevo")
        cards.append(f"""<article class="card req"><div class="who"><div class="avatar">{esc(r.user.email[:2].upper())}</div>
<div><div class="mail">{esc(r.user.email)}</div><div class="small">solicitud #{r.id} · {ago(r.created_at)} · {stamp(r.created_at)}</div></div>
<div class="right">{status_badge(r.status)}</div></div>
<dl class="kv"><dt>Plan</dt><dd><b>{esc(r.plan_name)}</b></dd><dt>Precio</dt><dd>{cup(r.price_cup)}</dd>
<dt>Contacto</dt><dd>{esc(r.contact) or "— (responder al correo)"}</dd><dt>Nota</dt><dd>{esc(r.user_note) or "—"}</dd>
<dt>Cuenta</dt><dd>{estado}</dd></dl><hr>
<div class="act"><form class="fi" method="post" action="/admin/purchases/{r.id}/approve">{hidden_back("/admin/solicitudes")}
<select name="modo"><option value="sumar">sumar al plan</option><option value="nuevo">plan nuevo</option></select>
<button class="btn tiny">Aprobar y activar</button></form>
<form class="fi" method="post" action="/admin/purchases/{r.id}/reject">{hidden_back("/admin/solicitudes")}
<input name="motivo" placeholder="motivo (se envía al usuario)" maxlength="300" style="width:200px">
<button class="btn warn tiny">Rechazar</button></form></div></article>""")

    history = db.scalars(select(PurchaseRequest).where(PurchaseRequest.status != shop.PENDING)
                         .order_by(PurchaseRequest.id.desc()).limit(60)).all()
    rows = "".join(
        f'<tr><td>#{r.id}</td><td>{esc(r.user.email)}</td><td>{esc(r.plan_name)}</td><td>{cup(r.price_cup)}</td>'
        f'<td>{status_badge(r.status)}</td><td class="small">{stamp(r.resolved_at)}</td>'
        f'<td class="small">{esc(r.resolved_by)}</td><td class="small">{esc(r.admin_note)}</td></tr>' for r in history
    )
    hist = (f'<div class="tbl"><table><tr><th>#</th><th>Usuario</th><th>Plan</th><th>Precio</th><th>Estado</th>'
            f'<th>Resuelta</th><th>Por</th><th>Nota</th></tr>{rows}</table></div>') if history else empty("Aún no hay historial.")

    body = f"""{toast(aviso, mal)}<h1>Solicitudes</h1>
<p class="sub">Compras pedidas desde la app. Confirma el pago por correo y aprueba: el plan se activa solo.
<a href="/admin/export/solicitudes.csv">Exportar CSV</a></p>
<h2>Pendientes ({len(waiting)})</h2>
{'<section class="grid">' + "".join(cards) + '</section>' if cards else empty("No hay solicitudes pendientes.")}
<h2>Historial</h2>{hist}"""
    return _done(page("solicitudes", body, "solicitudes", pend), aviso)


FILTERS = [("todos", "Todos"), ("plan", "Con plan"), ("sinplan", "Sin plan"), ("vence", "Vencen pronto"),
           ("suspendidos", "Suspendidos")]


def _user_card(user: User, sub: Subscription | None, plan: Plan | None, plans: list[Plan],
               devices: list[Device]) -> str:
    badge_html, detail = _plan_line(sub, plan)
    chips = "".join(
        f'<span class="chip">{esc(d.name)} · {esc(d.wg_ip or "sin IP")} · {"revocado" if d.revoked_at else "activo"}'
        + ("" if d.revoked_at else
           f'<form method="post" action="/admin/devices/{d.id}/revoke">{hidden_back("/admin/clientes")}<button>revocar</button></form>')
        + "</span>" for d in devices
    ) or '<span class="small">sin dispositivos</span>'
    options = "".join(f'<option value="{p.id}">{esc(p.name)} · {p.price_cup} CUP</option>' for p in plans)
    suspended = "" if user.is_active else " " + badge("off", "suspendida")
    back = hidden_back("/admin/clientes")
    return f"""<article class="card" data-email="{esc(user.email.lower())}">
<div class="who"><div class="avatar">{esc(user.email[:2].upper())}</div><div><div class="mail">{esc(user.email)}</div>
<div class="small">#{user.id} · alta {esc(user.created_at.date())} · último acceso {ago(user.last_login) if user.last_login else "nunca"}</div></div>
<div class="right">{badge_html}{suspended}</div></div>
{_quota_bar(sub)}<div class="small">{detail}</div><div class="chips">{chips}</div><hr>
<div class="act">
<form class="fi" method="post" action="/admin/users/{user.id}/grant">{back}<select name="plan_id">{options}</select>
<select name="modo"><option value="sumar">sumar</option><option value="nuevo">nuevo</option></select><button class="btn tiny">Dar plan</button></form>
<form class="fi" method="post" action="/admin/users/{user.id}/extend">{back}<input type="number" name="days" value="30" min="1" max="365" style="width:74px"><button class="btn ghost tiny">+ días</button></form>
<form class="fi" method="post" action="/admin/users/{user.id}/unlimited">{back}<button class="btn ghost tiny">{'quitar ilimitado' if sub and sub.unlimited else 'ilimitado'}</button></form>
<form class="fi" method="post" action="/admin/users/{user.id}/cut" data-confirm="¿Cortar el plan de {esc(user.email)}?">{back}<button class="btn ghost tiny">cortar plan</button></form>
<form class="fi" method="post" action="/admin/users/{user.id}/suspend">{back}<button class="btn ghost tiny">{'reactivar cuenta' if not user.is_active else 'suspender cuenta'}</button></form></div>
<div class="act">
<form class="fi" method="post" action="/admin/users/{user.id}/password">{back}<input type="password" name="password" placeholder="nueva clave" minlength="8" required style="width:140px"><button class="btn ghost tiny">cambiar</button></form>
<form class="fi" method="post" action="/admin/users/{user.id}/delete">{back}<input name="confirmar" placeholder="BORRAR" required style="width:90px"><button class="btn warn tiny">eliminar</button></form></div></article>"""


@router.get("/clientes")
def clients_view(request: Request, f: str = "todos", q: str = "", p: int = 1, db: Session = Depends(get_db)):
    if (g := _gate(request)):
        return g
    aviso, mal = _take_flash(request)
    now = datetime.utcnow()
    plans = db.scalars(select(Plan).where(Plan.is_active.is_(True)).order_by(Plan.price_cup)).all()
    all_plans = {pl.id: pl for pl in db.scalars(select(Plan)).all()}
    actives, devices = _active_map(db), _devices_map(db)
    needle = q.strip().lower()[:80]

    users = [u for u in db.scalars(select(User).order_by(User.id.desc())).all() if needle in u.email.lower()]
    def keep(u: User) -> bool:
        s = actives.get(u.id)
        return {"plan": s is not None, "sinplan": s is None,
                "vence": bool(s and not s.unlimited and s.expires_at < now + timedelta(days=3)),
                "suspendidos": not u.is_active}.get(f, True)
    users = [u for u in users if keep(u)]
    pages = max(1, -(-len(users) // PAGE_SIZE))
    p = min(max(1, p), pages)
    chunk = users[(p - 1) * PAGE_SIZE: p * PAGE_SIZE]

    tabs = "".join(f'<a class="tab{" on" if f == k else ""}" href="/admin/clientes?f={k}&q={esc(needle)}">{label}</a>'
                   for k, label in FILTERS)
    pager = ""
    if pages > 1:
        pager = '<div class="tabs" style="margin-top:16px">' + "".join(
            f'<a class="tab{" on" if i == p else ""}" href="/admin/clientes?f={esc(f)}&q={esc(needle)}&p={i}">{i}</a>'
            for i in range(1, pages + 1)) + "</div>"
    cards = "".join(_user_card(u, actives.get(u.id), all_plans.get(actives[u.id].plan_id) if u.id in actives else None,
                               plans, devices.get(u.id, [])) for u in chunk)

    body = f"""{toast(aviso, mal)}<h1>Clientes</h1><p class="sub">{len(users)} cuenta(s) con este filtro.</p>
<form method="get" action="/admin/clientes" class="act" style="margin:0 0 14px"><input type="hidden" name="f" value="{esc(f)}">
<input id="q" name="q" type="search" value="{esc(needle)}" placeholder="buscar por correo…" style="min-width:240px"><button class="btn ghost tiny">Buscar</button></form>
<div class="tabs">{tabs}</div>
<form method="post" action="/admin/users/create" class="act" style="margin:0 0 18px">{hidden_back("/admin/clientes")}
<input type="email" name="email" placeholder="crear cuenta: correo" required style="min-width:230px">
<input type="password" name="password" placeholder="clave inicial (8+)" minlength="8" required><button class="btn tiny">Crear cuenta</button></form>
<section class="grid">{cards or empty("Ningún cliente coincide.")}</section>{pager}"""
    return _done(page("clientes", body, "clientes", _pending_count(db)), aviso)


@router.get("/planes")
def plans_view(request: Request, db: Session = Depends(get_db)):
    if (g := _gate(request)):
        return g
    aviso, mal = _take_flash(request)
    plans = db.scalars(select(Plan).order_by(Plan.is_active.desc(), Plan.price_cup)).all()
    sold = dict(db.execute(select(PurchaseRequest.plan_id, func.count()).where(
        PurchaseRequest.status == shop.APPROVED).group_by(PurchaseRequest.plan_id)).all())
    rows = "".join(f"""<tr><form method="post" action="/admin/plans/{p.id}/update">{hidden_back("/admin/planes")}
<td><input name="name" value="{esc(p.name)}" required maxlength="80" style="width:150px"></td>
<td><input type="number" name="days" value="{p.days}" min="1" max="3650" style="width:70px"></td>
<td><input type="number" name="traffic_gb" value="{p.traffic_gb}" min="0" style="width:70px"></td>
<td><input type="number" name="max_devices" value="{p.max_devices}" min="1" max="20" style="width:60px"></td>
<td><input type="number" name="price_cup" value="{p.price_cup}" min="0" style="width:90px"></td>
<td><select name="activo"><option value="1" {"selected" if p.is_active else ""}>visible</option><option value="0" {"" if p.is_active else "selected"}>oculto</option></select></td>
<td class="small">{sold.get(p.id, 0)} ventas</td><td><button class="btn tiny">Guardar</button></td></form></tr>""" for p in plans)
    body = f"""{toast(aviso, mal)}<h1>Planes</h1>
<p class="sub">Lo que ven los usuarios en la app. «0 GB» = sin límite de tráfico. Ocultar un plan no afecta a quien ya lo tiene.</p>
<div class="tbl"><table><tr><th>Nombre</th><th>Días</th><th>GB</th><th>Dispos.</th><th>Precio CUP</th><th>Estado</th><th></th><th></th></tr>{rows}</table></div>
<h2>Nuevo plan</h2>
<form method="post" action="/admin/plans/create" class="act">{hidden_back("/admin/planes")}
<input name="name" placeholder="nombre (ej. 10 GB mensual)" required maxlength="80" style="min-width:210px">
<input type="number" name="days" value="30" min="1" max="3650" style="width:80px" title="días">
<input type="number" name="traffic_gb" value="10" min="0" style="width:80px" title="GB">
<input type="number" name="max_devices" value="1" min="1" max="20" style="width:70px" title="dispositivos">
<input type="number" name="price_cup" value="0" min="0" style="width:100px" title="precio CUP"><button class="btn">Crear plan</button></form>"""
    return _done(page("planes", body, "planes", _pending_count(db)), aviso)


@router.get("/actividad")
def activity_view(request: Request, db: Session = Depends(get_db)):
    if (g := _gate(request)):
        return g
    aviso, mal = _take_flash(request)
    logs = db.scalars(select(AuditLog).order_by(AuditLog.id.desc()).limit(200)).all()
    rows = "".join(f'<tr><td class="small">{stamp(l.at)}</td><td>{esc(l.actor)}</td><td>{badge("mute", l.action)}</td>'
                   f'<td>{esc(l.target)}</td><td class="small">{esc(l.detail)}</td></tr>' for l in logs)
    body = f"""{toast(aviso, mal)}<h1>Actividad</h1><p class="sub">Últimas 200 acciones del panel y de los usuarios.</p>
{'<div class="tbl"><table><tr><th>Cuándo</th><th>Quién</th><th>Acción</th><th>Sobre</th><th>Detalle</th></tr>' + rows + '</table></div>' if logs else empty("Sin actividad todavía.")}"""
    return _done(page("actividad", body, "actividad", _pending_count(db)), aviso)


@router.get("/sistema")
def system_view(request: Request, db: Session = Depends(get_db)):
    if (g := _gate(request)):
        return g
    aviso, mal = _take_flash(request)
    cfg = settings()
    mail_state = badge("ok", "configurado") if mailer.enabled() else badge("warn", "sin configurar")
    body = f"""{toast(aviso, mal)}<h1>Sistema</h1><p class="sub">Estado de los servicios auxiliares.</p>
<div class="card" style="max-width:640px"><dl class="kv">
<dt>Correo saliente</dt><dd>{mail_state}</dd><dt>Puerto / seguridad</dt><dd>{cfg.smtp_port} · {esc(cfg.smtp_security)}</dd>
<dt>Remitente</dt><dd>{esc(cfg.mail_from)}</dd><dt>Avisos de solicitudes a</dt><dd>{esc(cfg.admin_notify_email) or "— (sin definir: solo verás el aviso en el panel)"}</dd>
<dt>Hora del servidor</dt><dd>{stamp(datetime.utcnow())}</dd></dl><hr>
<form method="post" action="/admin/system/testmail" class="act">{hidden_back("/admin/sistema")}
<input type="email" name="to" placeholder="enviar prueba a…" value="{esc(cfg.admin_notify_email)}" required style="min-width:240px">
<button class="btn tiny">Enviar correo de prueba</button></form></div>"""
    return _done(page("sistema", body, "sistema", _pending_count(db)), aviso)


@router.get("/api/pending")
def api_pending(request: Request, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return JSONResponse({"error": "no autorizado"}, status_code=401)
    return {"pending": _pending_count(db)}


def _csv_cell(value: object) -> str:
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@", "\t", "\r") else text  # evita fórmulas en Excel


@router.get("/export/solicitudes.csv")
def export_requests(request: Request, db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["id", "usuario", "plan", "precio_cup", "estado", "creada_utc", "resuelta_utc", "por", "contacto", "nota_usuario", "nota_admin"])
    for r in db.scalars(select(PurchaseRequest).order_by(PurchaseRequest.id)).all():
        writer.writerow([_csv_cell(v) for v in (r.id, r.user.email, r.plan_name, r.price_cup, r.status, r.created_at,
                                                r.resolved_at, r.resolved_by, r.contact, r.user_note, r.admin_note)])
    return Response(out.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="solicitudes.csv"', "Cache-Control": "no-store"})


# --------------------------------------------------------------------- acciones

@router.post("/login")
def login(request: Request, usuario: str = Form(""), clave: str = Form("")):
    client = request.client.host if request.client else "desconocido"
    key = key_for("admin", usuario, client)
    espera = limiter.remaining_lock(key)
    if espera:
        return _login_page(f"Demasiados intentos desde esta conexión. Espera {espera // 60 + 1} minuto(s).", mal=True)
    if usuario.strip().lower() != settings().admin_username or not _check_password(clave):
        bloqueo = limiter.register_failure(key)
        if bloqueo:
            return _login_page(f"Acceso bloqueado {bloqueo // 60} minutos por intentos fallidos.", mal=True)
        return _login_page("Usuario o contraseña incorrectos.", mal=True)
    limiter.register_success(key)
    exp = datetime.now(timezone.utc) + timedelta(hours=SESSION_HOURS)
    token = jwt.encode({"sub": settings().admin_username, "typ": "admin", "exp": exp},
                       settings().jwt_secret, algorithm=settings().jwt_algorithm)
    response = _redirect("Bienvenido de nuevo.")
    response.set_cookie(COOKIE, token, max_age=SESSION_HOURS * 3600, httponly=True, samesite="strict")
    return response


@router.post("/logout")
def logout():
    response = RedirectResponse("/admin", status_code=303)
    response.delete_cookie(COOKIE)
    return response


@router.post("/purchases/{request_id}/approve")
def approve_request(request: Request, request_id: int, modo: str = Form("sumar"), volver: str = Form("/admin"),
                    db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    try:
        req, sub = shop.approve(db, request_id, stack=(modo != "nuevo"))
    except shop.PurchaseError as exc:
        return _redirect(exc.message, mal=True, to=volver)
    aviso = f"Aprobada: {req.plan_name} para {req.user.email} → {sub.traffic_gb} GB, vence {sub.expires_at.date()}"
    return _redirect(aviso + (" · correo enviado" if mailer.enabled() else ""), to=volver)


@router.post("/purchases/{request_id}/reject")
def reject_request(request: Request, request_id: int, motivo: str = Form(""), volver: str = Form("/admin"),
                   db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    try:
        req = shop.reject(db, request_id, motivo)
    except shop.PurchaseError as exc:
        return _redirect(exc.message, mal=True, to=volver)
    return _redirect(f"Rechazada la solicitud #{req.id}", to=volver)


@router.post("/users/create")
def create_user(request: Request, email: str = Form(...), password: str = Form(...), volver: str = Form("/admin"),
                db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    email = email.strip().lower()
    if db.scalar(select(User).where(func.lower(User.email) == email)):
        return _redirect("Ese correo ya existe.", mal=True, to=volver)
    if len(password) < 8:
        return _redirect("La contraseña necesita 8 caracteres o más.", mal=True, to=volver)
    db.add(User(email=email, password_hash=hash_password(password)))
    log_action(db, "cuenta creada", email)
    db.commit()
    return _redirect(f"Cuenta creada: {email}", to=volver)


@router.post("/users/{user_id}/grant")
def grant_plan(request: Request, user_id: int, plan_id: int = Form(...), modo: str = Form("sumar"),
               volver: str = Form("/admin"), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user, plan = db.get(User, user_id), db.get(Plan, plan_id)
    if user is None or plan is None:
        return _redirect("Usuario o plan inexistente.", mal=True, to=volver)
    if modo == "nuevo":
        current = active_subscription(db, user)
        if current is not None:
            current.is_active = False
            db.commit()
    sub = grant(db, user, plan)
    log_action(db, "plan dado", user.email, f"{plan.name} ({modo})")
    db.commit()
    return _redirect(f"{user.email}: {plan.name} (modo {modo}) → {sub.traffic_gb} GB, vence {sub.expires_at.date()}", to=volver)


@router.post("/users/{user_id}/extend")
def extend_plan(request: Request, user_id: int, days: int = Form(30), volver: str = Form("/admin"),
                db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect("Usuario inexistente.", mal=True, to=volver)
    try:
        sub = extend(db, user, max(1, min(days, 365)))
    except ValueError as exc:
        return _redirect(str(exc), mal=True, to=volver)
    log_action(db, "días añadidos", user.email, f"+{days}")
    db.commit()
    return _redirect(f"{user.email}: ahora vence {sub.expires_at.date()}", to=volver)


@router.post("/users/{user_id}/cut")
def cut_plan(request: Request, user_id: int, volver: str = Form("/admin"), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect("Usuario inexistente.", mal=True, to=volver)
    cut(db, user)
    log_action(db, "plan cortado", user.email)
    db.commit()
    return _redirect(f"{user.email}: acceso cortado", to=volver)


@router.post("/users/{user_id}/unlimited")
def toggle_unlimited(request: Request, user_id: int, volver: str = Form("/admin"), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect("Usuario inexistente.", mal=True, to=volver)
    actual = active_subscription(db, user)
    try:
        sub = set_unlimited(db, user, not (actual is not None and actual.unlimited))
    except ValueError as exc:
        return _redirect(str(exc), mal=True, to=volver)
    log_action(db, "ilimitado", user.email, "activado" if sub.unlimited else "quitado")
    db.commit()
    return _redirect(f"{user.email}: " + ("plan ILIMITADO" if sub.unlimited else "vuelve a plan normal"), to=volver)


@router.post("/users/{user_id}/suspend")
def toggle_suspend(request: Request, user_id: int, volver: str = Form("/admin"), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect("Usuario inexistente.", mal=True, to=volver)
    user.is_active = not user.is_active
    log_action(db, "reactivada" if user.is_active else "suspendida", user.email)
    db.commit()
    return _redirect(f"{user.email}: cuenta {'reactivada' if user.is_active else 'suspendida'}", to=volver)


@router.post("/users/{user_id}/password")
def change_password(request: Request, user_id: int, password: str = Form(...), volver: str = Form("/admin"),
                    db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None or len(password) < 8:
        return _redirect("No se pudo cambiar la contraseña.", mal=True, to=volver)
    user.password_hash = hash_password(password)
    log_action(db, "clave cambiada", user.email)
    db.commit()
    return _redirect(f"{user.email}: contraseña actualizada", to=volver)


@router.post("/users/{user_id}/delete")
def delete_user(request: Request, user_id: int, confirmar: str = Form(""), volver: str = Form("/admin"),
                db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    user = db.get(User, user_id)
    if user is None:
        return _redirect(to=volver)
    if confirmar.strip().upper() != "BORRAR":
        return _redirect("Escribe BORRAR para confirmar la eliminación.", mal=True, to=volver)
    email = user.email
    for model in (Device, Subscription, PurchaseRequest):
        for row in db.scalars(select(model).where(model.user_id == user_id)).all():
            db.delete(row)
    db.delete(user)
    log_action(db, "cuenta eliminada", email)
    db.commit()
    return _redirect(f"Cuenta eliminada: {email}", to=volver)


@router.post("/devices/{device_id}/revoke")
def revoke_device(request: Request, device_id: int, volver: str = Form("/admin"), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    device = db.get(Device, device_id)
    if device is not None:
        device.revoked_at = datetime.utcnow()
        log_action(db, "dispositivo revocado", f"#{device.user_id}", device.name)
        db.commit()
    return _redirect("Dispositivo revocado.", to=volver)


def _plan_fields(name: str, days: int, traffic_gb: int, max_devices: int, price_cup: int):
    name = " ".join(name.split())[:80]
    if not name:
        return None
    return dict(name=name, days=max(1, min(days, 3650)), traffic_gb=max(0, traffic_gb),
                max_devices=max(1, min(max_devices, 20)), price_cup=max(0, price_cup))


@router.post("/plans/create")
def create_plan(request: Request, name: str = Form(...), days: int = Form(30), traffic_gb: int = Form(0),
                max_devices: int = Form(1), price_cup: int = Form(0), volver: str = Form("/admin/planes"),
                db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    fields = _plan_fields(name, days, traffic_gb, max_devices, price_cup)
    if fields is None:
        return _redirect("El plan necesita un nombre.", mal=True, to=volver)
    db.add(Plan(**fields, is_active=True))
    log_action(db, "plan creado", fields["name"], f'{fields["traffic_gb"]} GB · {fields["price_cup"]} CUP')
    db.commit()
    return _redirect(f"Plan creado: {fields['name']}", to=volver)


@router.post("/plans/{plan_id}/update")
def update_plan(request: Request, plan_id: int, name: str = Form(...), days: int = Form(30), traffic_gb: int = Form(0),
                max_devices: int = Form(1), price_cup: int = Form(0), activo: str = Form("1"),
                volver: str = Form("/admin/planes"), db: Session = Depends(get_db)):
    if not _session_ok(request):
        return _redirect()
    plan = db.get(Plan, plan_id)
    fields = _plan_fields(name, days, traffic_gb, max_devices, price_cup)
    if plan is None or fields is None:
        return _redirect("No se pudo guardar el plan.", mal=True, to=volver)
    for key, value in fields.items():
        setattr(plan, key, value)
    plan.is_active = activo == "1"
    log_action(db, "plan editado", plan.name, f'{plan.traffic_gb} GB · {plan.price_cup} CUP · {"visible" if plan.is_active else "oculto"}')
    db.commit()
    return _redirect(f"Plan guardado: {plan.name}", to=volver)


@router.post("/system/testmail")
def test_mail(request: Request, to: str = Form(...), volver: str = Form("/admin/sistema")):
    if not _session_ok(request):
        return _redirect()
    if not mailer.enabled():
        return _redirect("El correo no está configurado (falta SMTP_HOST en .env).", mal=True, to=volver)
    mailer.send(to.strip(), "Prueba de correo · vpnmax.com", "Si lees esto, el correo saliente funciona.\n", wait=True)
    return _redirect(f"Prueba enviada a {to.strip()} (revisa la bandeja; los errores quedan en el log).", to=volver)
