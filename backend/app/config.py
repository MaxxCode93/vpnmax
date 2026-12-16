from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./vpnmax.db"
    jwt_secret: str = "dev-only-secret-change-me"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60
    refresh_token_days: int = 30
    ovpn_template_dir: str = "/opt/vpnmax/ovpn"
    ovpn_host: str = "186.242.208.72"
    ovpn_port: int = 443
    awg_endpoint: str = "186.242.208.72"
    awg_port: int = 4443
    awg_server_public_key: str = ""
    awg_subnet: str = "10.66.66"
    awg_params: str = "Jc=4,Jmin=40,Jmax=70,S1=86,S2=574,H1=1234567,H2=2345678,H3=3456789,H4=4567890"
    # WireGuard estándar (sin ofuscación): segundo modo de conexión. Mientras
    # wg_server_public_key esté vacío el modo NO existe para la app (ver docs/PLAN_PROTOCOLOS.md).
    wg_endpoint: str = ""  # vacío = el mismo host que awg_endpoint
    wg_port: int = 51820
    wg_subnet: str = "10.66.67"
    wg_server_public_key: str = ""
    # IKEv2/IPsec (strongSwan). El modo se oculta mientras falte la dirección o la CA.
    ikev2_server: str = ""
    ikev2_ca_file: str = "/opt/vpnmax/ikev2-ca.pem"
    internal_token: str = "cambiar-en-produccion"
    admin_username: str = "admin"
    admin_password_hash: str = ""
    admin_password_file: str = "/opt/vpnmax/admin.hash"

    # Orígenes de la web que pueden llamar a la API desde el navegador (separados por comas).
    # En desarrollo añadir http://localhost:5173
    web_origins: str = "https://vpnmax.rhasoft.tech"
    # SameSite de la cookie de sesión de la web. "lax" mientras web y API sean del mismo sitio
    # (vpnmax.rhasoft.tech y api.rhasoft.tech). Solo "none" si se prueba desde otro sitio.
    web_cookie_samesite: str = "lax"

    # Correo saliente (el servidor de correo del VPS). Sin smtp_host no se envía nada.
    smtp_host: str = ""
    smtp_port: int = 25
    smtp_security: str = "none"  # none | starttls | ssl  (con TLS se verifica el certificado)
    smtp_user: str = ""
    smtp_password: str = ""
    mail_from: str = "VPN Max <no-reply@vpnmax.com>"
    # A quién avisar cuando llega una solicitud de compra nueva.
    admin_notify_email: str = ""
    # Contacto que se muestra al usuario en el correo de aprobación/rechazo.
    support_email: str = ""



@lru_cache
def settings() -> Settings:
    return Settings()
