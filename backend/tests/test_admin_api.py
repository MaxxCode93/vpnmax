"""API JSON del panel admin (/admin/api/*): rol is_admin, permisos y acciones."""
from sqlalchemy import select

from app.db import SessionLocal
from app.models import AuditLog
from conftest import admin_headers, register


def test_admin_api_requires_admin_role(client):
    assert client.get("/admin/api/overview").status_code == 401
    h = register(client, email="cliente@correo.com")
    assert client.get("/admin/api/overview", headers=h).status_code == 403
    assert client.get("/admin/api/users", headers=h).status_code == 403
    assert client.get("/me", headers=h).json()["is_admin"] is False


def test_me_exposes_is_admin_and_overview(client):
    h = admin_headers(client)
    me = client.get("/me", headers=h).json()
    assert me["is_admin"] is True

    data = client.get("/admin/api/overview", headers=h).json()
    assert data["stats"]["total_users"] == 1
    assert data["stats"]["with_plan"] == 0
    assert data["stats"]["pending"] == 0
    assert data["pending_preview"] == [] and data["expiring_soon_list"] == []


def test_admin_users_grant_extend_cut_unlimited_suspend(client):
    h = admin_headers(client)
    plan_id = client.get("/plans").json()[0]["id"]

    r = client.post("/admin/api/users", headers=h,
                    json={"email": "nuevo@correo.com", "password": "password123", "is_admin": False})
    assert r.status_code == 201
    uid = r.json()["id"]

    # filtros y búsqueda
    data = client.get("/admin/api/users?f=sinplan&q=nuevo", headers=h).json()
    assert data["total"] == 1 and data["items"][0]["email"] == "nuevo@correo.com"
    assert data["items"][0]["subscription"] is None and data["items"][0]["is_admin"] is False

    assert client.post(f"/admin/api/users/{uid}/grant", headers=h,
                       json={"plan_id": plan_id, "mode": "sumar"}).status_code == 200
    item = client.get("/admin/api/users?q=nuevo", headers=h).json()["items"][0]
    assert item["subscription"]["plan_name"] == "1 GB mensual"
    assert item["subscription"]["traffic_gb"] == 1
    assert item["subscription"]["expires_at"].endswith("Z")

    assert client.post(f"/admin/api/users/{uid}/extend", headers=h, json={"days": 10}).status_code == 200
    assert client.post(f"/admin/api/users/{uid}/unlimited", headers=h).json()["unlimited"] is True
    item = client.get("/admin/api/users?q=nuevo", headers=h).json()["items"][0]
    assert item["subscription"]["unlimited"] is True and item["subscription"]["expires_at"] is None
    assert client.post(f"/admin/api/users/{uid}/unlimited", headers=h).json()["unlimited"] is False

    assert client.post(f"/admin/api/users/{uid}/cut", headers=h).status_code == 200
    assert client.get("/admin/api/users?q=nuevo", headers=h).json()["items"][0]["subscription"] is None

    assert client.post(f"/admin/api/users/{uid}/suspend", headers=h).json()["is_active"] is False
    assert client.post(f"/admin/api/users/{uid}/suspend", headers=h).json()["is_active"] is True

    assert client.post(f"/admin/api/users/{uid}/password", headers=h,
                       json={"password": "otra-clave-larga"}).status_code == 200
    assert client.post("/auth/login", json={"email": "nuevo@correo.com",
                                            "password": "otra-clave-larga"}).status_code == 200

    with SessionLocal() as db:
        actions = {a.action for a in db.scalars(select(AuditLog)).all()}
    assert {"cuenta creada", "plan dado", "días añadidos", "ilimitado", "plan cortado",
            "suspendida", "clave cambiada"} <= actions


def test_admin_cannot_remove_own_admin_nor_delete_itself(client):
    h = admin_headers(client)
    me = client.get("/me", headers=h).json()
    assert client.post(f"/admin/api/users/{me['id']}/admin", headers=h).status_code == 400
    assert client.post(f"/admin/api/users/{me['id']}/suspend", headers=h).status_code == 400
    assert client.request("DELETE", f"/admin/api/users/{me['id']}", headers=h,
                          json={"confirm": "BORRAR"}).status_code == 400


def test_admin_purchases_flow(client):
    h = admin_headers(client)
    buyer = register(client, email="compra@correo.com")
    plan_id = client.get("/plans").json()[0]["id"]
    rid = client.post("/purchases", headers=buyer, json={"plan_id": plan_id, "contact": "555"}
                      ).json()["id"]

    data = client.get("/admin/api/purchases", headers=h).json()
    assert [p["id"] for p in data["pending"]] == [rid]
    assert data["pending"][0]["user_has_active_plan"] is False
    assert data["history"] == []

    csv_text = client.get("/admin/api/purchases/export.csv", headers=h).text
    assert "compra@correo.com" in csv_text and csv_text.startswith("id,usuario,plan")

    r = client.post(f"/admin/api/purchases/{rid}/approve", headers=h, json={"mode": "sumar"})
    assert r.status_code == 200 and r.json()["ok"] is True and r.json()["mail_sent"] is False
    assert client.get("/me", headers=buyer).json()["traffic_gb"] == 1
    # ya resuelta: 409
    assert client.post(f"/admin/api/purchases/{rid}/approve", headers=h,
                       json={"mode": "sumar"}).status_code == 409

    data = client.get("/admin/api/purchases", headers=h).json()
    assert data["pending"] == [] and data["history"][0]["status"] == "approved"
    assert data["history"][0]["resolved_by"] == "jefe@correo.com"


def test_admin_rejects_purchase_with_reason(client):
    h = admin_headers(client)
    buyer = register(client, email="otro@correo.com")
    plan_id = client.get("/plans").json()[0]["id"]
    rid = client.post("/purchases", headers=buyer, json={"plan_id": plan_id}).json()["id"]
    assert client.post(f"/admin/api/purchases/{rid}/reject", headers=h,
                       json={"reason": "no llegó el pago"}).status_code == 200
    hist = client.get("/admin/api/purchases", headers=h).json()["history"]
    assert hist[0]["status"] == "rejected" and hist[0]["admin_note"] == "no llegó el pago"


def test_admin_plans_system_and_audit(client):
    h = admin_headers(client)
    r = client.post("/admin/api/plans", headers=h,
                    json={"name": "10 GB mensual", "days": 30, "traffic_gb": 10, "max_devices": 1,
                          "price_cup": 3500, "is_active": True})
    assert r.status_code == 201
    pid = r.json()["id"]
    assert client.put(f"/admin/api/plans/{pid}", headers=h,
                      json={"name": "10 GB mensual", "days": 30, "traffic_gb": 10, "max_devices": 1,
                            "price_cup": 4000, "is_active": False}).status_code == 200
    plans = {p["name"]: p for p in client.get("/admin/api/plans", headers=h).json()}
    assert plans["10 GB mensual"]["price_cup"] == 4000
    assert plans["10 GB mensual"]["is_active"] is False and plans["10 GB mensual"]["sales_count"] == 0

    sysinfo = client.get("/admin/api/system", headers=h).json()
    assert sysinfo["mail_enabled"] is False and sysinfo["protocols"]["amneziawg"] is True
    assert sysinfo["server_utc"].endswith("Z")
    # sin SMTP configurado el envío de prueba avisa en vez de fingir
    assert client.post("/admin/api/system/testmail", headers=h,
                       json={"to": "jefe@correo.com"}).status_code == 400

    logs = client.get("/admin/api/audit", headers=h).json()
    assert logs[0]["action"] == "plan editado" and logs[0]["actor"] == "jefe@correo.com"


def test_csv_export_neutralizes_formulas(client):
    h = admin_headers(client)
    buyer = register(client, email="formula@correo.com")
    plan_id = client.get("/plans").json()[0]["id"]
    client.post("/purchases", headers=buyer,
                json={"plan_id": plan_id, "contact": "<script>alert(1)</script>",
                      "note": "=cmd|' /C calc'!A0"})
    csv_text = client.get("/admin/api/purchases/export.csv", headers=h).text
    assert "'=cmd" in csv_text            # sin fórmulas activas en Excel
    assert "<script>" in csv_text         # el CSV es texto: React escapa al pintarlo, aquí no se recorta


def test_admin_delete_user_removes_its_rows(client):
    h = admin_headers(client)
    r = client.post("/admin/api/users", headers=h,
                    json={"email": "borrar@correo.com", "password": "password123", "is_admin": False})
    uid = r.json()["id"]
    assert client.request("DELETE", f"/admin/api/users/{uid}", headers=h,
                          json={"confirm": "si"}).status_code == 400
    assert client.request("DELETE", f"/admin/api/users/{uid}", headers=h,
                          json={"confirm": "borrar"}).status_code == 200
    assert client.get("/admin/api/users?q=borrar", headers=h).json()["total"] == 0
