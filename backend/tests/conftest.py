import os
import tempfile

# Base temporal y secretos de prueba, antes de importar la app.
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["JWT_SECRET"] = "test-secret-test-secret-test-secret-123"
os.environ["SMTP_HOST"] = ""

import pytest
from fastapi.testclient import TestClient

from sqlalchemy import update

from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Plan, User
from app.ratelimit import limiter


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    limiter._fails.clear()
    limiter._locked.clear()
    with SessionLocal() as db:
        db.add_all([Plan(name="1 GB mensual", days=30, traffic_gb=1, max_devices=1, price_cup=500),
                    Plan(name="Viejo", days=30, traffic_gb=9, max_devices=1, price_cup=9, is_active=False)])
        db.commit()
    with TestClient(app) as c:
        yield c


def register(client, email="Ana@Correo.com", password="password123"):
    r = client.post("/auth/register", json={"email": email, "password": password})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access']}"}


def admin_headers(client, email="jefe@correo.com", password="password123"):
    """Registra la cuenta y le da el rol admin (users.is_admin) directamente en la base."""
    headers = register(client, email=email, password=password)
    with SessionLocal() as db:
        db.execute(update(User).where(User.email == email).values(is_admin=True))
        db.commit()
    return headers


@pytest.fixture()
def admin(client):
    """Cabeceras de un admin de la API JSON. El panel HTML se retiró en W8."""
    return admin_headers(client)
