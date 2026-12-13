from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..schemas import Credentials, TokenPair
from ..security import create_token, decode_token, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])
bearer = HTTPBearer(auto_error=False)


@router.post("/register", response_model=TokenPair, status_code=status.HTTP_201_CREATED)
def register(payload: Credentials, db: Session = Depends(get_db)):
    if db.scalar(select(User).where(User.email == payload.email)):
        raise HTTPException(status_code=409, detail="Ese correo ya está registrado")

    user = User(email=payload.email, password_hash=hash_password(payload.password))
    db.add(user)
    db.commit()

    return TokenPair(access=create_token(user.id, "access"), refresh=create_token(user.id, "refresh"))


@router.post("/login", response_model=TokenPair)
def login(payload: Credentials, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Credenciales incorrectas")
    if not user.is_active:
        raise HTTPException(status_code=403, detail="Cuenta suspendida")

    user.last_login = datetime.utcnow()
    db.commit()

    return TokenPair(access=create_token(user.id, "access"), refresh=create_token(user.id, "refresh"))


@router.post("/refresh", response_model=TokenPair)
def refresh(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
):
    if credentials is None:
        raise HTTPException(status_code=401, detail="Falta el token de refresco")
    try:
        claims = decode_token(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Token inválido")
    if claims.get("typ") != "refresh":
        raise HTTPException(status_code=401, detail="Se esperaba un token de refresco")

    user_id = int(claims["sub"])
    return TokenPair(access=create_token(user_id, "access"), refresh=create_token(user_id, "refresh"))
