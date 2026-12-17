"""Correo saliente por el servidor SMTP del VPS con plantillas en MySQL.

- Si `SMTP_HOST` está vacío, no se envía nada (el sistema funciona igual).
- Cada tipo de correo se gestiona desde Admin (`email_templates`): habilitar/deshabilitar,
  modo (HTML + texto o solo texto plano), asunto y cuerpo.
- Se envía en un hilo aparte: un correo lento o caído nunca retrasa ni rompe la API.
"""
from datetime import datetime
import html as html_lib
import logging
import smtplib
import ssl
import threading
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr

from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .db import SessionLocal
from .models import EmailTemplate

log = logging.getLogger("vpnmax.mail")
BRAND = "https://vpnmax.rhasoft.tech/"

DEFAULT_TEMPLATES: dict[str, dict] = {
    "purchase_received": {
        "name": "Solicitud de compra recibida",
        "description": "Se envía al usuario cuando crea una solicitud de plan.",
        "enabled": True,
        "send_html": True,
        "subject": "Recibimos tu solicitud · {plan}",
        "body_text": (
            "Hola,\n\n"
            "Recibimos tu solicitud del plan «{plan}» ({price_cup} CUP).\n"
            "Un administrador verificará tu pago y te avisaremos por este mismo correo cuando quede activo.\n\n"
            "— {brand}"
        ),
        "placeholders": "{plan}, {price_cup}, {brand}",
    },
    "purchase_approved": {
        "name": "Plan activado (aprobada)",
        "description": "Se envía al usuario cuando un admin aprueba su compra.",
        "enabled": True,
        "send_html": True,
        "subject": "Plan activado · {plan}",
        "body_text": (
            "Hola,\n\n"
            "Tu plan «{plan}» ya está activo.\n"
            "Tráfico total: {traffic_gb} GB · vence: {expires} (UTC).\n"
            "Abre la app VPN Max y conéctate cuando quieras.\n\n"
            "— {brand}"
        ),
        "placeholders": "{plan}, {traffic_gb}, {expires}, {brand}",
    },
    "purchase_rejected": {
        "name": "Solicitud rechazada",
        "description": "Se envía al usuario cuando un admin rechaza su solicitud.",
        "enabled": True,
        "send_html": True,
        "subject": "Tu solicitud no pudo procesarse · {plan}",
        "body_text": (
            "Hola,\n\n"
            "Tu solicitud del plan «{plan}» no pudo completarse.{motivo_bloque}\n"
            "Si crees que es un error, responde a este correo y lo revisamos.\n\n"
            "— {brand}"
        ),
        "placeholders": "{plan}, {reason}, {motivo_bloque}, {brand}",
    },
    "admin_new_request": {
        "name": "Aviso al admin (nueva compra)",
        "description": "Se envía al correo de notificaciones del admin al llegar una solicitud.",
        "enabled": True,
        "send_html": True,
        "subject": "Nueva solicitud: {plan} · {email}",
        "body_text": (
            "Usuario: {email}\n"
            "Plan: {plan} ({price_cup} CUP)\n"
            "Contacto: {contact}\n"
            "Nota: {note}\n\n"
            "Revísala en el panel: Admin → Solicitudes."
        ),
        "placeholders": "{email}, {plan}, {price_cup}, {contact}, {note}",
    },
    "password_change_code": {
        "name": "Código OTP cambio de clave",
        "description": "Se envía al usuario con el código de 6 dígitos para cambiar su contraseña.",
        "enabled": True,
        "send_html": True,
        "subject": "Código de verificación: {code} · VPN Max",
        "body_text": (
            "Hola,\n\n"
            "Tu código de verificación para cambiar la contraseña en VPN Max es: {code}\n"
            "Válido por {expires_minutes} minutos.\n\n"
            "Si no solicitaste este cambio, ignora este correo.\n\n"
            "— {brand}"
        ),
        "placeholders": "{code}, {expires_minutes}, {brand}",
    },
    "password_changed_notice": {
        "name": "Aviso de clave actualizada",
        "description": "Se envía al usuario tras confirmar el cambio de contraseña.",
        "enabled": True,
        "send_html": True,
        "subject": "Tu contraseña de VPN Max fue actualizada",
        "body_text": (
            "Hola,\n\n"
            "La contraseña de tu cuenta en VPN Max fue actualizada correctamente.\n"
            "Si no fuiste tú, contacta de inmediato con soporte.\n\n"
            "— {brand}"
        ),
        "placeholders": "{brand}",
    },
}


class _SafeDict(dict):
    def __missing__(self, key: str) -> str:
        return "{" + key + "}"


def ensure_default_templates(db: Session) -> None:
    existing = set(db.scalars(select(EmailTemplate.key)).all())
    added = False
    for key, cfg in DEFAULT_TEMPLATES.items():
        if key not in existing:
            db.add(
                EmailTemplate(
                    key=key,
                    name=cfg["name"],
                    description=cfg["description"],
                    enabled=cfg["enabled"],
                    send_html=cfg["send_html"],
                    subject=cfg["subject"],
                    body_text=cfg["body_text"],
                    placeholders=cfg["placeholders"],
                )
            )
            added = True
    if added:
        db.commit()


def enabled() -> bool:
    return bool(settings().smtp_host.strip())


def _deliver(msg: EmailMessage) -> None:
    cfg = settings()
    try:
        if cfg.smtp_security == "ssl":
            server: smtplib.SMTP = smtplib.SMTP_SSL(
                cfg.smtp_host, cfg.smtp_port, timeout=15, context=ssl.create_default_context()
            )
        else:
            server = smtplib.SMTP(cfg.smtp_host, cfg.smtp_port, timeout=15)
        with server:
            if cfg.smtp_security == "starttls":
                server.starttls(context=ssl.create_default_context())
            if cfg.smtp_user:
                server.login(cfg.smtp_user, cfg.smtp_password)
            server.send_message(msg)
        log.info("correo enviado a %s", msg["To"])
    except Exception as exc:  # nunca propagar: el correo es accesorio
        log.warning("no se pudo enviar correo a %s: %s", msg["To"], exc)


def build(to: str, subject: str, text: str, html: str | None = None) -> EmailMessage:
    msg = EmailMessage()
    msg["From"] = settings().mail_from
    msg["To"] = to
    msg["Subject"] = subject
    if settings().support_email:
        msg["Reply-To"] = settings().support_email
    msg["Date"] = formatdate(localtime=False)
    _from = parseaddr(str(msg["From"]))[1]
    _domain = _from.split("@")[-1] if "@" in _from else None
    msg["Message-ID"] = make_msgid(domain=_domain)
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    return msg


def send(to: str, subject: str, text: str, wait: bool = False, html: str | None = None) -> bool:
    """Encola un correo. Devuelve False si el correo está desactivado o el mensaje es inválido."""
    if not enabled() or not to:
        return False
    try:
        msg = build(to, subject, text, html=html)
    except Exception as exc:
        log.warning("correo inválido para %r: %s", to, exc)
        return False
    if wait:
        _deliver(msg)
        return True
    threading.Thread(target=_deliver, args=(msg,), daemon=True).start()
    return True


def _render_brand_html(title: str, body_text: str, highlight_code: str | None = None) -> str:
    safe_title = html_lib.escape(title)
    paragraphs = [
        f"<p style=\"margin:0 0 12px;font-size:14px;line-height:1.6;color:#D4D8E0;\">{html_lib.escape(line)}</p>"
        if line.strip()
        else "<div style=\"height:8px;\"></div>"
        for line in body_text.splitlines()
    ]
    code_block = ""
    if highlight_code:
        code_block = f"""
        <div style="margin:18px 0;background-color:#07080A;border:1px solid #242933;border-radius:14px;padding:16px 20px;text-align:center;">
          <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#9097A6;margin-bottom:6px;">Código de verificación</div>
          <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#B6F23B;">{html_lib.escape(highlight_code)}</div>
        </div>
        """
    return f"""<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>{safe_title}</title>
</head>
<body style="margin:0;padding:0;background-color:#07080A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F4F6F8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#07080A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#101215;border:1px solid #242933;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:22px 26px 16px;border-bottom:1px solid #1A1E26;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width:28px;height:28px;background-color:#B6F23B;border-radius:8px;text-align:center;vertical-align:middle;font-weight:900;color:#0B1203;font-size:15px;">M</td>
                  <td style="padding-left:10px;font-size:16px;font-weight:800;color:#F4F6F8;letter-spacing:-0.02em;">VPN Max</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 26px;">
              <h1 style="margin:0 0 14px;font-size:18px;font-weight:800;color:#F4F6F8;">{safe_title}</h1>
              {code_block}
              {"".join(paragraphs)}
            </td>
          </tr>
          <tr>
            <td style="padding:14px 26px;background-color:#0B0D10;border-top:1px solid #1A1E26;font-size:11px;color:#5D6575;">
              VPN Max · {BRAND} · Mensaje automático
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _send_template(key: str, to: str, variables: dict, wait: bool = False, highlight_code: str | None = None) -> bool:
    if not enabled() or not to:
        return False
    db = SessionLocal()
    try:
        ensure_default_templates(db)
        tpl = db.scalar(select(EmailTemplate).where(EmailTemplate.key == key))
        if tpl is None:
            return False
        if not tpl.enabled:
            log.info("correo %s deshabilitado desde admin; omitiendo envío a %s", key, to)
            return False
        fmt = _SafeDict({**variables, "brand": BRAND})
        subject = tpl.subject.format_map(fmt)
        text = tpl.body_text.format_map(fmt)
        html = _render_brand_html(subject, text, highlight_code=highlight_code) if tpl.send_html else None
    finally:
        db.close()
    return send(to, subject, text, wait=wait, html=html)


# ------------------------------------------------------------------ plantillas públicas

def purchase_received(to: str, plan: str, price_cup: int) -> bool:
    return _send_template("purchase_received", to, {"plan": plan, "price_cup": price_cup})


def purchase_approved(to: str, plan: str, expires: str, traffic_gb: int) -> bool:
    return _send_template(
        "purchase_approved",
        to,
        {"plan": plan, "expires": expires, "traffic_gb": traffic_gb},
    )


def purchase_rejected(to: str, plan: str, reason: str | None) -> bool:
    motivo_bloque = f"\nMotivo: {reason}" if reason else ""
    return _send_template(
        "purchase_rejected",
        to,
        {"plan": plan, "reason": reason or "—", "motivo_bloque": motivo_bloque},
    )


def admin_new_request(to: str, email: str, plan: str, price_cup: int, contact: str | None,
                      note: str | None) -> bool:
    return _send_template(
        "admin_new_request",
        to,
        {
            "email": email,
            "plan": plan,
            "price_cup": price_cup,
            "contact": contact or "—",
            "note": note or "—",
        },
    )


def password_change_code(to: str, code: str, expires_minutes: int = 15) -> bool:
    return _send_template(
        "password_change_code",
        to,
        {"code": code, "expires_minutes": expires_minutes},
        highlight_code=code,
    )


def password_changed_notice(to: str) -> bool:
    return _send_template("password_changed_notice", to, {})
