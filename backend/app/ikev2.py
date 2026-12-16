"""IKEv2/IPsec: credenciales EAP por dispositivo y config para `Ikev2VpnProfile` (Android 11+).

A diferencia de WireGuard, aquí no hay claves públicas que cargar en la interfaz: strongSwan
autentica con usuario y contraseña (EAP-MSCHAPv2) y la CA propia que firma el certificado del
servidor. La CA viaja en la respuesta (por TLS con pin), así que el APK no crece.
"""
import secrets
from pathlib import Path

from .config import settings
from .models import Device


def _ca_pem() -> str:
    path = Path(settings().ikev2_ca_file)
    try:
        return path.read_text(encoding="utf-8").strip() if path.is_file() else ""
    except OSError:
        return ""


def ikev2_enabled() -> bool:
    """El modo existe solo cuando el servidor tiene strongSwan listo: dirección y CA configuradas."""
    return bool(settings().ikev2_server) and bool(_ca_pem())


def new_credentials() -> tuple[str, str]:
    """Usuario y contraseña EAP nuevos. El usuario no revela el correo; la clave es larga y aleatoria."""
    return "u" + secrets.token_hex(6), secrets.token_urlsafe(18)


def build_config(device: Device) -> dict:
    """Lo que la app necesita para armar el perfil. Se entrega como JSON, no como texto de config."""
    return {
        "server": settings().ikev2_server,
        "identity": device.ikev2_user,
        "username": device.ikev2_user,
        "password": device.ikev2_password,
        "ca_pem": _ca_pem(),
    }
