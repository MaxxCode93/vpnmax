"""AmneziaWG: claves por dispositivo, IP fija y generación de la configuración."""
import base64
import ipaddress

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.x25519 import X25519PrivateKey
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import settings
from .models import Device


def _b64(raw: bytes) -> str:
    return base64.b64encode(raw).decode()


def generate_keypair() -> tuple[str, str]:
    """Par de claves Curve25519 en base64, como las que usa WireGuard/AmneziaWG."""
    private = X25519PrivateKey.generate()
    private_raw = private.private_bytes(
        serialization.Encoding.Raw,
        serialization.PrivateFormat.Raw,
        serialization.NoEncryption(),
    )
    public_raw = private.public_key().public_bytes(
        serialization.Encoding.Raw, serialization.PublicFormat.Raw
    )
    return _b64(private_raw), _b64(public_raw)


def allocate_ip(db: Session) -> str:
    """Primera IP libre de la subred del túnel (10.66.66.x, el .1 es el servidor)."""
    cfg = settings()
    used = {ip for (ip,) in db.execute(select(Device.wg_ip).where(Device.wg_ip.is_not(None)))}
    for host in range(2, 255):
        candidate = f"{cfg.awg_subnet}.{host}"
        if candidate not in used:
            return candidate
    raise RuntimeError("Sin IPs libres en la subred del túnel")


def build_config(device: Device, user_email: str) -> str:
    """Configuración awg-quick lista para importar o aplicar en la app."""
    cfg = settings()
    params = dict(
        item.split("=", 1) for item in cfg.awg_params.split(",") if "=" in item
    )
    address = device.wg_ip or ""
    lines = [
        "# VPN Max — perfil AmneziaWG",
        f"# usuario: {user_email}   dispositivo: {device.name}",
        "[Interface]",
        f"PrivateKey = {device.wg_private_key}",
        f"Address = {address}/24",
        "DNS = 1.1.1.1, 9.9.9.9",
        "MTU = 1420",
    ]
    for key in ("Jc", "Jmin", "Jmax", "S1", "S2", "H1", "H2", "H3", "H4"):
        if key in params:
            lines.append(f"{key} = {params[key]}")
    lines += [
        "",
        "[Peer]",
        f"PublicKey = {cfg.awg_server_public_key}",
        f"Endpoint = {cfg.awg_endpoint}:{cfg.awg_port}",
        "AllowedIPs = 0.0.0.0/0, ::/0",
        "PersistentKeepalive = 25",
        "",
    ]
    return "\n".join(lines)


def wireguard_enabled() -> bool:
    """El modo WireGuard solo existe cuando el servidor tiene su interfaz preparada."""
    return bool(settings().wg_server_public_key)


def wireguard_ip(awg_ip: str | None) -> str:
    """IP del dispositivo en la subred de WireGuard: mismo último octeto que en AmneziaWG.

    Reutiliza `wg_ip` (10.66.66.7 -> 10.66.67.7) y evita una columna nueva en la base.
    """
    host = (awg_ip or "").rsplit(".", 1)[-1]
    return f"{settings().wg_subnet}.{host}"


def build_wireguard_config(device: Device, user_email: str) -> str:
    """Configuración WireGuard estándar: las mismas claves del dispositivo, sin parámetros de ofuscación."""
    cfg = settings()
    endpoint = cfg.wg_endpoint or cfg.awg_endpoint
    lines = [
        "# VPN Max — perfil WireGuard",
        f"# usuario: {user_email}   dispositivo: {device.name}",
        "[Interface]",
        f"PrivateKey = {device.wg_private_key}",
        f"Address = {wireguard_ip(device.wg_ip)}/24",
        "DNS = 1.1.1.1, 9.9.9.9",
        "MTU = 1420",
        "",
        "[Peer]",
        f"PublicKey = {cfg.wg_server_public_key}",
        f"Endpoint = {endpoint}:{cfg.wg_port}",
        "AllowedIPs = 0.0.0.0/0, ::/0",
        "PersistentKeepalive = 25",
        "",
    ]
    return "\n".join(lines)


def tunnel_subnet() -> ipaddress.IPv4Network:
    return ipaddress.IPv4Network(f"{settings().awg_subnet}.0/24")
