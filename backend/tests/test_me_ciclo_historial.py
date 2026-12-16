"""Lo que la web necesita de /me: plan vencido, ciclo acumulado e histórico diario.

También cubre la reutilización de un nombre de dispositivo revocado.
"""
from datetime import datetime, timedelta

from sqlalchemy import select

from app.config import settings
from app.db import SessionLocal
from app.models import Device, Plan, Subscription, User, UsageDaily
from app.subscriptions import grant
from conftest import register


def _con_plan(client, email="ana@correo.com", plan_name="1 GB mensual"):
    headers = register(client, email)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        grant(db, user, db.scalar(select(Plan).where(Plan.name == plan_name)))
    return headers


def _internal():
    return {"X-Internal-Token": settings().internal_token}


# ---------------------------------------------------------------- plan vencido


def test_nunca_tuvo_plan_no_trae_plan_vencido(client):
    h = register(client)
    me = client.get("/me", headers=h).json()
    assert me["plan"] is None
    assert me["expired_plan"] is None and me["expired_at"] is None
    assert me["started_at"] is None and me["days_total"] is None and me["days_left"] is None


def test_plan_vencido_se_distingue_de_sin_plan(client):
    h = _con_plan(client)
    with SessionLocal() as db:
        sub = db.scalar(select(Subscription))
        sub.expires_at = datetime.utcnow() - timedelta(days=1)
        db.commit()

    me = client.get("/me", headers=h).json()
    # ya no hay plan activo...
    assert me["plan"] is None and me["traffic_gb"] is None and me["expires_at"] is None
    # ...pero sí se sabe cuál fue y cuándo terminó
    assert me["expired_plan"] == "1 GB mensual"
    assert me["expired_at"] and me["expired_at"].endswith("Z")


def test_plan_activo_no_trae_plan_vencido(client):
    h = _con_plan(client)
    me = client.get("/me", headers=h).json()
    assert me["plan"] == "1 GB mensual"
    assert me["expired_plan"] is None and me["expired_at"] is None


# --------------------------------------------------- ciclo y acumulación de GB/días


def test_el_ciclo_expone_inicio_dias_totales_y_restantes(client):
    h = _con_plan(client)
    me = client.get("/me", headers=h).json()
    assert me["started_at"] and me["started_at"].endswith("Z")
    assert me["days_total"] == 30
    assert 29 <= me["days_left"] <= 30


def test_comprar_otro_plan_suma_gb_y_dias_en_el_mismo_ciclo(client):
    with SessionLocal() as db:
        db.add(Plan(name="2 GB quincenal", days=15, traffic_gb=2, max_devices=1, price_cup=800))
        db.commit()

    h = _con_plan(client)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == "ana@correo.com"))
        grant(db, user, db.scalar(select(Plan).where(Plan.name == "2 GB quincenal")))

    me = client.get("/me", headers=h).json()
    # `plan` es el último comprado; GB y días son la suma del ciclo
    assert me["plan"] == "2 GB quincenal"
    assert me["traffic_gb"] == 3
    assert me["days_total"] == 45
    assert me["started_at"] and me["started_at"].endswith("Z")


# ------------------------------------------------------- historial diario de consumo


def test_usage_alimenta_el_historial_diario_y_el_total(client):
    h = _con_plan(client)
    r = client.post("/connection/usage", headers=_internal(),
                    json={"email": "ana@correo.com", "rx_bytes": 1000, "tx_bytes": 500})
    assert r.status_code == 200
    client.post("/connection/usage", headers=_internal(),
                json={"email": "ana@correo.com", "rx_bytes": 250, "tx_bytes": 0})

    today = datetime.utcnow().date()
    with SessionLocal() as db:
        row = db.scalar(select(UsageDaily).where(UsageDaily.day == today))
        assert row is not None and row.bytes == 1750

    me = client.get("/me", headers=h).json()
    assert me["used_gb"] == round(1750 / 1024**3, 3)

    series = client.get("/me/usage?days=3", headers=h).json()
    assert len(series) == 3
    assert series[-1] == {"day": today.isoformat(), "bytes": 1750}
    assert [p["bytes"] for p in series[:-1]] == [0, 0]


def test_historial_valida_dias_y_exige_sesion(client):
    h = _con_plan(client)
    assert client.get("/me/usage").status_code == 401
    assert client.get("/me/usage?days=0", headers=h).status_code == 422
    assert client.get("/me/usage?days=91", headers=h).status_code == 422
    assert len(client.get("/me/usage", headers=h).json()) == 30


# -------------------------------------------- nombre de dispositivo revocado reutilizable


def _config(client, h, device):
    return client.get(f"/connection/amneziawg?device={device}", headers=h)


def test_dispositivo_revocado_se_reutiliza_con_claves_nuevas(client):
    h = _con_plan(client)
    first = _config(client, h, "phone")
    assert first.status_code == 200
    old_key = [ln for ln in first.text.splitlines() if ln.startswith("PrivateKey")][0]

    assert client.post("/connection/revoke?device=phone", headers=h).json()["revoked"] is True
    assert client.get("/me/devices", headers=h).json()[0]["revoked_at"] is not None

    again = _config(client, h, "phone")
    assert again.status_code == 200
    new_key = [ln for ln in again.text.splitlines() if ln.startswith("PrivateKey")][0]
    assert new_key != old_key

    with SessionLocal() as db:
        row = db.scalar(select(Device).where(Device.name == "phone"))
        assert row.revoked_at is None
    assert client.get("/me/devices", headers=h).json()[0]["revoked_at"] is None


def test_revocado_no_se_puede_revivir_si_el_plan_esta_lleno(client):
    h = _con_plan(client)  # el plan permite 1 dispositivo
    assert _config(client, h, "phone").status_code == 200
    client.post("/connection/revoke?device=phone", headers=h)
    assert _config(client, h, "tablet").status_code == 200

    r = _config(client, h, "phone")
    assert r.status_code == 409
    assert "1 dispositivo" in r.json()["detail"]
