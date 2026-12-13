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


@lru_cache
def settings() -> Settings:
    return Settings()
