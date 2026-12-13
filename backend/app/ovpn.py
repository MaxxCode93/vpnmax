"""
Construcción del perfil OpenVPN por usuario.

Fase F0: plantilla + sustitución de marcadores. La emisión real de certificados
por usuario (CA propia, un cert por dispositivo, revocación) entra en F1 y vive
en infra/openvpn/scripts. Aquí no se guardan secretos: solo se leen del disco
del servidor con permisos restringidos.
"""
from pathlib import Path

from .config import settings


def build_profile(user_email: str, device_name: str) -> str:
    cfg = settings()
    template = Path(cfg.ovpn_template_dir) / "client.tpl"
    if not template.exists():
        raise FileNotFoundError(f"Falta la plantilla {template}")

    body = template.read_text()
    body = body.replace("@@HOST@@", cfg.ovpn_host)
    body = body.replace("@@PORT@@", str(cfg.ovpn_port))
    body = body.replace("@@USERNAME@@", user_email)
    body = body.replace("@@DEVICE@@", device_name)
    return body
