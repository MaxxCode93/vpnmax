"""Sesión para la web (vpnmax.rhasoft.tech).

La app Android guarda los tokens en el teléfono y usa /auth/*. Un navegador no debe dejar el token
de refresco donde pueda leerlo un script, así que aquí el refresh viaja en una cookie HttpOnly y al
JSON solo llega el access token (corto). La lógica de /auth/* se reutiliza tal cual (incluidos los
límites de intentos): este módulo solo cambia cómo se entregan los tokens.
"""
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..schemas import Credentials, TokenPair
from . import auth as app_auth

router = APIRouter(prefix="/auth/web", tags=["auth-web"])

COOKIE_NAME = "vpnmax_refresh"
COOKIE_PATH = "/auth/web"


class WebSession(BaseModel):
    access: str
    # Segundos de vida del access token: la web lo renueva un poco antes de que caduque.
    expires_in: int


def _require_web_origin(request: Request) -> None:
    """Defensa CSRF: estas rutas usan la cookie, así que solo aceptan peticiones hechas desde la web."""
    allowed = {o.strip() for o in settings().web_origins.split(",") if o.strip()}
    if request.headers.get("origin") not in allowed:
        raise HTTPException(status_code=403, detail="Origen no permitido")


def _cookie_options() -> dict:
    return {
        "path": COOKIE_PATH,
        "secure": True,
        "httponly": True,
        "samesite": settings().web_cookie_samesite,
    }


def _session(response: Response, pair: TokenPair) -> WebSession:
    cfg = settings()
    response.set_cookie(
        COOKIE_NAME,
        pair.refresh,
        max_age=cfg.refresh_token_days * 86400,
        **_cookie_options(),
    )
    response.headers["Cache-Control"] = "no-store"
    return WebSession(access=pair.access, expires_in=cfg.access_token_minutes * 60)


@router.post("/register", response_model=WebSession, status_code=201)
def register(
    request: Request,
    response: Response,
    payload: Credentials,
    db: Session = Depends(get_db),
):
    _require_web_origin(request)
    return _session(response, app_auth.register(request, payload, db))


@router.post("/login", response_model=WebSession)
def login(
    request: Request,
    response: Response,
    payload: Credentials,
    db: Session = Depends(get_db),
):
    _require_web_origin(request)
    return _session(response, app_auth.login(payload, db))


@router.post("/refresh", response_model=WebSession)
def refresh(request: Request, response: Response, db: Session = Depends(get_db)):
    _require_web_origin(request)
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status_code=401, detail="Sin sesión")
    pair = app_auth.refresh(HTTPAuthorizationCredentials(scheme="Bearer", credentials=token), db)
    return _session(response, pair)


@router.post("/logout", status_code=204)
def logout(request: Request):
    _require_web_origin(request)
    response = Response(status_code=204)
    response.delete_cookie(COOKIE_NAME, **_cookie_options())
    return response
