from contextlib import asynccontextmanager
import logging

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import inspect, text
from sqlalchemy.orm import Session

from .admin_api import router as admin_api_router
from .config import settings
from .db import Base, SessionLocal, engine, get_db
from .mailer import ensure_default_templates
from .models import SystemSettings
from .routers import account, auth, connection, devices, purchases, web_auth

# El panel HTML antiguo (/admin) se retiró en W8: su sitio es la web.
WEB_ADMIN_URL = "https://vpnmax.rhasoft.tech"
DEFAULT_APK_URL = "https://github.com/MaxxCode93/vpnmax/releases/latest/download/vpnmax-release.apk"


def _ensure_system_settings_columns() -> None:
    """Añade columnas nuevas a system_settings en bases de datos ya existentes."""
    inspector = inspect(engine)
    if not inspector.has_table("system_settings"):
        return
    existing = {col["name"] for col in inspector.get_columns("system_settings")}
    alters = {
        "latest_version_code": "ALTER TABLE system_settings ADD COLUMN latest_version_code INTEGER NOT NULL DEFAULT 1",
        "latest_version_name": "ALTER TABLE system_settings ADD COLUMN latest_version_name VARCHAR(32) NOT NULL DEFAULT '0.1.0'",
        "min_supported_version_code": "ALTER TABLE system_settings ADD COLUMN min_supported_version_code INTEGER NOT NULL DEFAULT 1",
        "apk_download_url": f"ALTER TABLE system_settings ADD COLUMN apk_download_url VARCHAR(500) NOT NULL DEFAULT '{DEFAULT_APK_URL}'",
        "release_notes": "ALTER TABLE system_settings ADD COLUMN release_notes VARCHAR(500) NOT NULL DEFAULT ''",
    }
    with engine.begin() as conn:
        for col, ddl in alters.items():
            if col not in existing:
                conn.execute(text(ddl))


@asynccontextmanager
async def lifespan(app: FastAPI):
    cfg = settings()
    if cfg.jwt_secret == "dev-only-secret-change-me":
        logging.getLogger("vpnmax").warning("jwt_secret usa el valor por defecto de desarrollo; cámbialo en .env")
    if cfg.internal_token == "cambiar-en-produccion":
        logging.getLogger("vpnmax").warning("internal_token usa el valor por defecto de desarrollo; cámbialo en .env")
    Base.metadata.create_all(bind=engine)
    _ensure_system_settings_columns()
    db = SessionLocal()
    try:
        ensure_default_templates(db)
    finally:
        db.close()
    yield


app = FastAPI(title="VPN Max API", version="0.1.0", lifespan=lifespan)

# La web (vpnmax.rhasoft.tech) llama a esta API desde otro origen. Solo se permiten los
# orígenes de WEB_ORIGINS (separados por comas). La app Android no usa CORS.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings().web_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth.router)
app.include_router(web_auth.router)
app.include_router(account.router)
app.include_router(devices.router)
app.include_router(connection.router)
app.include_router(purchases.router)
# API JSON del panel: lo consume la web y solo responde a cuentas con is_admin.
app.include_router(admin_api_router)


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/app/version")
def app_version(db: Session = Depends(get_db)):
    row = db.get(SystemSettings, 1)
    if row is None:
        return {
            "latest_version_code": 1,
            "latest_version_name": "0.1.0",
            "min_supported_version_code": 1,
            "apk_download_url": DEFAULT_APK_URL,
            "release_notes": "",
        }
    return {
        "latest_version_code": int(row.latest_version_code or 1),
        "latest_version_name": row.latest_version_name or "0.1.0",
        "min_supported_version_code": int(row.min_supported_version_code or 1),
        "apk_download_url": (row.apk_download_url or DEFAULT_APK_URL).strip(),
        "release_notes": (row.release_notes or "").strip(),
    }


# W8: el panel HTML viejo (admin_web.py) ya no existe. Quien tenga un marcador antiguo
# (/admin, /admin/solicitudes…) acaba en la web. Va al final para no tapar /admin/api/*.
@app.get("/admin", include_in_schema=False)
@app.get("/admin/{resto:path}", include_in_schema=False)
def panel_retirado(resto: str = ""):
    return RedirectResponse(WEB_ADMIN_URL, status_code=308)
