import os
import tempfile

# Base temporal y secretos de prueba, antes de importar la app.
_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["JWT_SECRET"] = "test-secret-test-secret-test-secret-123"
os.environ["SMTP_HOST"] = ""
os.environ["ADMIN_PASSWORD_HASH"] = ""

import pytest
from fastapi.testclient import TestClient

from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Plan
from app.ratelimit import limiter
from app.security import hash_password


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


@pytest.fixture()
def admin(client, monkeypatch):
    from app import admin_web
    monkeypatch.setattr(admin_web, "_check_password", lambda p: p == "clave-admin")
    r = client.post("/admin/login", data={"usuario": "admin", "clave": "clave-admin"}, follow_redirects=False)
    assert r.status_code == 303
    return client


def register(client, email="Ana@Correo.com", password="password123"):
    r = client.post("/auth/register", json={"email": email, "password": password})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access']}"}
