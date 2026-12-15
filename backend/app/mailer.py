"""Correo saliente por el servidor SMTP del VPS.

- Si `SMTP_HOST` está vacío, no se envía nada (el sistema funciona igual).
- Se envía en un hilo aparte: un correo lento o caído nunca retrasa ni rompe la API.
- Los textos usan siempre el nombre público (vpnmax.com), nunca la IP.
"""
import logging
import smtplib
import ssl
import threading
from email.message import EmailMessage
from email.utils import formatdate, make_msgid, parseaddr

from .config import settings

log = logging.getLogger("vpnmax.mail")
BRAND = "vpnmax.com"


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


def build(to: str, subject: str, text: str) -> EmailMessage:
    msg = EmailMessage()  # rechaza saltos de línea en cabeceras (sin inyección)
    msg["From"] = settings().mail_from
    msg["To"] = to
    msg["Subject"] = subject
    if settings().support_email:
        msg["Reply-To"] = settings().support_email
    # Cabeceras que los filtros anti-spam esperan ver siempre.
    msg["Date"] = formatdate(localtime=False)
    _from = parseaddr(str(msg["From"]))[1]
    _domain = _from.split("@")[-1] if "@" in _from else None
    msg["Message-ID"] = make_msgid(domain=_domain)
    msg.set_content(text)
    return msg


def send(to: str, subject: str, text: str, wait: bool = False) -> bool:
    """Encola un correo. Devuelve False si el correo está desactivado o el mensaje es inválido."""
    if not enabled() or not to:
        return False
    try:
        msg = build(to, subject, text)
    except Exception as exc:
        log.warning("correo inválido para %r: %s", to, exc)
        return False
    if wait:
        _deliver(msg)
        return True
    threading.Thread(target=_deliver, args=(msg,), daemon=True).start()
    return True


# ------------------------------------------------------------------ plantillas

def purchase_received(to: str, plan: str, price_cup: int) -> bool:
    return send(
        to,
        f"Recibimos tu solicitud · {plan}",
        f"Hola,\n\nRecibimos tu solicitud del plan «{plan}» ({price_cup} CUP).\n"
        "Un administrador la revisará y te escribiremos por este mismo correo con "
        "las instrucciones de pago. Cuando se confirme, el plan se activa en tu cuenta.\n\n"
        f"— {BRAND}\n",
    )


def purchase_approved(to: str, plan: str, expires: str, traffic_gb: int) -> bool:
    return send(
        to,
        f"Plan activado · {plan}",
        f"Hola,\n\nTu plan «{plan}» ya está activo.\n"
        f"Tráfico total: {traffic_gb} GB · vence: {expires} (UTC).\n"
        "Abre la app y conéctate cuando quieras.\n\n"
        f"— {BRAND}\n",
    )


def purchase_rejected(to: str, plan: str, reason: str | None) -> bool:
    motivo = f"\nMotivo: {reason}\n" if reason else ""
    return send(
        to,
        f"Tu solicitud no pudo procesarse · {plan}",
        f"Hola,\n\nTu solicitud del plan «{plan}» no pudo completarse.{motivo}\n"
        "Si crees que es un error, responde a este correo y lo revisamos.\n\n"
        f"— {BRAND}\n",
    )


def admin_new_request(to: str, email: str, plan: str, price_cup: int, contact: str | None,
                      note: str | None) -> bool:
    return send(
        to,
        f"Nueva solicitud: {plan} · {email}",
        f"Usuario: {email}\nPlan: {plan} ({price_cup} CUP)\n"
        f"Contacto: {contact or '—'}\nNota: {note or '—'}\n\n"
        "Apruébala o recházala en el panel: /admin → Solicitudes.\n",
    )
