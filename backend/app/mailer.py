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


def build(to: str, subject: str, text: str, html: str | None = None) -> EmailMessage:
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


def _render_security_html(title: str, lead: str, body_html: str, footer_note: str) -> str:
    return f"""<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>{title}</title>
</head>
<body style="margin:0;padding:0;background-color:#07080A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#F4F6F8;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#07080A;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#101215;border:1px solid #242933;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:24px 28px 18px;border-bottom:1px solid #1A1E26;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width:28px;height:28px;background-color:#B6F23B;border-radius:8px;text-align:center;vertical-align:middle;font-weight:900;color:#0B1203;font-size:15px;">M</td>
                  <td style="padding-left:10px;font-size:16px;font-weight:800;color:#F4F6F8;letter-spacing:-0.02em;">VPN Max</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <h1 style="margin:0 0 10px;font-size:19px;font-weight:800;color:#F4F6F8;">{title}</h1>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.55;color:#9097A6;">{lead}</p>
              {body_html}
              <p style="margin:20px 0 0;font-size:12px;line-height:1.55;color:#5D6575;">{footer_note}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px;background-color:#0B0D10;border-top:1px solid #1A1E26;font-size:11px;color:#5D6575;">
              VPN Max · {BRAND} · Mensaje automático de seguridad
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def password_change_code(to: str, code: str, expires_minutes: int = 15) -> bool:
    text = (
        f"Hola,\n\n"
        f"Tu código de verificación para cambiar la contraseña en VPN Max es: {code}\n"
        f"Válido por {expires_minutes} minutos.\n\n"
        "Si no solicitaste este cambio, ignora este correo.\n\n"
        f"— {BRAND}\n"
    )
    body_html = f"""
      <div style="background-color:#07080A;border:1px solid #242933;border-radius:14px;padding:18px 20px;text-align:center;">
        <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.08em;color:#9097A6;margin-bottom:6px;">Código de verificación</div>
        <div style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:30px;font-weight:800;letter-spacing:8px;color:#B6F23B;">{code}</div>
        <div style="font-size:12px;color:#8FD3FF;margin-top:8px;">Válido por {expires_minutes} minutos</div>
      </div>
    """
    html = _render_security_html(
        title="Confirma el cambio de contraseña",
        lead="Recibimos una solicitud para actualizar la contraseña de tu cuenta en VPN Max. Introduce este código en el panel para continuar:",
        body_html=body_html,
        footer_note="Si no solicitaste este cambio, puedes ignorar este mensaje. Tu contraseña actual seguirá funcionando.",
    )
    return send(to, f"Código de verificación: {code} · VPN Max", text, html=html)


def password_changed_notice(to: str) -> bool:
    text = (
        "Hola,\n\n"
        "La contraseña de tu cuenta en VPN Max fue actualizada correctamente.\n"
        "Si no fuiste tú, contacta de inmediato con soporte.\n\n"
        f"— {BRAND}\n"
    )
    body_html = """
      <div style="background-color:#07080A;border:1px solid #242933;border-left:4px solid #B6F23B;border-radius:12px;padding:14px 16px;font-size:13px;color:#F4F6F8;">
        Contraseña actualizada correctamente. Ya puedes iniciar sesión con tu nueva clave en la web y en la app Android.
      </div>
    """
    html = _render_security_html(
        title="Contraseña actualizada",
        lead="Te confirmamos que la contraseña de tu cuenta VPN Max ha sido cambiada.",
        body_html=body_html,
        footer_note="Si no reconoces esta actividad, responde a este correo o escribe a soporte cuanto antes.",
    )
    return send(to, "Tu contraseña de VPN Max fue actualizada", text, html=html)
