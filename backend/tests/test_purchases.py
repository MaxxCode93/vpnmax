from sqlalchemy import select

from app.db import SessionLocal
from app.models import AuditLog, PurchaseRequest, User
from conftest import register


def test_register_normalizes_email_and_blocks_duplicates(client):
    register(client, "Ana@Correo.com")
    assert client.post("/auth/register", json={"email": "ana@correo.com", "password": "password123"}).status_code == 409
    assert client.post("/auth/login", json={"email": "ANA@correo.com", "password": "password123"}).status_code == 200


def test_register_rate_limited(client):
    for i in range(5):
        assert client.post("/auth/register", json={"email": f"u{i}@x.com", "password": "password123"}).status_code == 201
    assert client.post("/auth/register", json={"email": "u9@x.com", "password": "password123"}).status_code == 429


def test_new_user_has_no_plan_and_sees_only_active_plans(client):
    h = register(client)
    me = client.get("/me", headers=h).json()
    assert me["plan"] is None and me["pending_purchase"] is None and me["traffic_gb"] is None
    plans = client.get("/plans").json()
    assert [p["name"] for p in plans] == ["1 GB mensual"]


def test_purchase_flow_approve_activates_plan(client, admin):
    h = register(client)
    plan_id = client.get("/plans").json()[0]["id"]
    r = client.post("/purchases", headers=h, json={"plan_id": plan_id, "contact": " +53  555 ", "note": "pago por transferencia"})
    assert r.status_code == 201 and r.json()["status"] == "pending"
    rid = r.json()["id"]

    me = client.get("/me", headers=h).json()
    assert me["pending_purchase"]["id"] == rid and me["plan"] is None
    # una sola pendiente
    assert client.post("/purchases", headers=h, json={"plan_id": plan_id}).status_code == 409

    # el panel (API JSON) la muestra y avisa
    assert client.get("/admin/api/overview", headers=admin).json()["stats"]["pending"] == 1
    pending = client.get("/admin/api/purchases", headers=admin).json()["pending"]
    assert [p["user_email"] for p in pending] == ["ana@correo.com"]

    r = client.post(f"/admin/api/purchases/{rid}/approve", headers=admin, json={"mode": "sumar"})
    assert r.status_code == 200 and r.json()["ok"] is True
    me = client.get("/me", headers=h).json()
    assert me["plan"] == "1 GB mensual" and me["traffic_gb"] == 1 and me["pending_purchase"] is None
    assert me["expires_at"].endswith("Z")
    # aprobar otra vez no suma de nuevo
    assert client.post(f"/admin/api/purchases/{rid}/approve", headers=admin,
                       json={"mode": "sumar"}).status_code == 409
    assert client.get("/me", headers=h).json()["traffic_gb"] == 1
    assert client.get("/admin/api/overview", headers=admin).json()["stats"]["pending"] == 0
    with SessionLocal() as db:
        assert [a.action for a in db.scalars(select(AuditLog).order_by(AuditLog.id))] == ["solicitud", "aprobada"]


def test_reject_and_cancel(client, admin):
    h = register(client)
    plan_id = client.get("/plans").json()[0]["id"]
    rid = client.post("/purchases", headers=h, json={"plan_id": plan_id}).json()["id"]
    assert client.post(f"/admin/api/purchases/{rid}/reject", headers=admin,
                       json={"reason": "no llegó el pago"}).status_code == 200
    hist = client.get("/purchases", headers=h).json()
    assert hist[0]["status"] == "rejected" and hist[0]["admin_note"] == "no llegó el pago"
    assert client.delete(f"/purchases/{rid}", headers=h).status_code == 409

    rid2 = client.post("/purchases", headers=h, json={"plan_id": plan_id}).json()["id"]
    assert client.delete(f"/purchases/{rid2}", headers=h).json()["status"] == "cancelled"
    # otro usuario no puede tocar solicitudes ajenas
    h2 = register(client, "otro@x.com")
    rid3 = client.post("/purchases", headers=h, json={"plan_id": plan_id}).json()["id"]
    assert client.delete(f"/purchases/{rid3}", headers=h2).status_code == 404


def test_hidden_plan_cannot_be_bought_and_validation(client):
    h = register(client)
    hidden = [p for p in [{"id": 2}]][0]["id"]
    assert client.post("/purchases", headers=h, json={"plan_id": hidden}).status_code == 404
    assert client.post("/purchases", headers=h, json={"plan_id": 1, "note": "x" * 301}).status_code == 422
    assert client.post("/purchases", json={"plan_id": 1}).status_code == 401


def test_suspended_user_loses_access(client, admin):
    h = register(client)
    with SessionLocal() as db:
        uid = db.scalar(select(User.id))
    assert client.post(f"/admin/api/users/{uid}/suspend", headers=admin).status_code == 200
    assert client.get("/me", headers=h).status_code == 403
    assert client.post("/auth/login", json={"email": "ana@correo.com", "password": "password123"}).status_code == 403


def test_old_html_panel_is_retired(client, admin):
    """W8: el panel HTML (/admin, admin_web.py) ya no existe; redirige a la web."""
    for path in ["/admin", "/admin/solicitudes", "/admin/clientes", "/admin/planes", "/admin/actividad",
                 "/admin/sistema", "/admin/login"]:
        r = client.get(path, follow_redirects=False)
        assert r.status_code == 308, path
        assert r.headers["location"] == "https://vpnmax.rhasoft.tech"
    # el JSON sigue en pie, pero exige token de admin
    assert client.get("/admin/api/overview").status_code == 401
    assert client.get("/admin/api/overview", headers=admin).status_code == 200


def test_admin_plans_editable_through_json_api(client, admin):
    register(client)
    r = client.post("/admin/api/plans", headers=admin,
                    json={"name": "10 GB", "days": 30, "traffic_gb": 10, "max_devices": 2,
                          "price_cup": 1500, "is_active": True})
    assert r.status_code == 201
    assert "10 GB" in [p["name"] for p in client.get("/plans").json()]
    plan_id = client.get("/plans").json()[0]["id"]
    assert client.put(f"/admin/api/plans/{plan_id}", headers=admin,
                      json={"name": "1 GB mensual", "days": 30, "traffic_gb": 1, "max_devices": 1,
                            "price_cup": 600, "is_active": False}).status_code == 200
    assert "1 GB mensual" not in [p["name"] for p in client.get("/plans").json()]


def test_mail_sent_on_events_and_no_header_injection(client, admin, monkeypatch):
    from app import mailer
    from app.config import settings
    sent = []
    monkeypatch.setattr(settings(), "smtp_host", "localhost")
    monkeypatch.setattr(settings(), "admin_notify_email", "jefe@vpnmax.com")
    monkeypatch.setattr(mailer, "_deliver", lambda msg: sent.append((msg["To"], msg["Subject"], msg.get_content())))
    monkeypatch.setattr(mailer.threading, "Thread", lambda target, args, daemon: type("T", (), {"start": lambda s: target(*args)})())
    h = register(client)
    rid = client.post("/purchases", headers=h, json={"plan_id": 1}).json()["id"]
    assert [m[0] for m in sent] == ["ana@correo.com", "jefe@vpnmax.com"]
    assert client.post(f"/admin/api/purchases/{rid}/approve", headers=admin,
                       json={"mode": "sumar"}).json()["mail_sent"] is True
    assert sent[-1][1].startswith("Plan activado") and "186." not in sent[-1][2]
    assert mailer.send("a@b.com\nBcc: x@y.com", "s", "t") is False  # cabecera con salto de línea rechazada
