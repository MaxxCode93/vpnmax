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

    # el panel la muestra y avisa
    assert client.get("/admin/api/pending").json() == {"pending": 1}
    assert "ana@correo.com" in client.get("/admin/solicitudes").text

    r = admin.post(f"/admin/purchases/{rid}/approve", data={"modo": "sumar", "volver": "/admin/solicitudes"}, follow_redirects=False)
    assert r.status_code == 303
    me = client.get("/me", headers=h).json()
    assert me["plan"] == "1 GB mensual" and me["traffic_gb"] == 1 and me["pending_purchase"] is None
    assert me["expires_at"].endswith("Z")
    # aprobar otra vez no suma de nuevo
    admin.post(f"/admin/purchases/{rid}/approve", data={"modo": "sumar"}, follow_redirects=False)
    assert client.get("/me", headers=h).json()["traffic_gb"] == 1
    assert client.get("/admin/api/pending").json() == {"pending": 0}
    with SessionLocal() as db:
        assert [a.action for a in db.scalars(select(AuditLog).order_by(AuditLog.id))] == ["solicitud", "aprobada"]


def test_reject_and_cancel(client, admin):
    h = register(client)
    plan_id = client.get("/plans").json()[0]["id"]
    rid = client.post("/purchases", headers=h, json={"plan_id": plan_id}).json()["id"]
    admin.post(f"/admin/purchases/{rid}/reject", data={"motivo": "no llegó el pago"}, follow_redirects=False)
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
    admin.post(f"/admin/users/{uid}/suspend", data={}, follow_redirects=False)
    assert client.get("/me", headers=h).status_code == 403
    assert client.post("/auth/login", json={"email": "ana@correo.com", "password": "password123"}).status_code == 403


def test_admin_requires_session_and_escapes_html(client, admin):
    anon = client.__class__(client.app)
    assert "Entrar" in anon.get("/admin/solicitudes").text
    assert anon.get("/admin/api/pending").status_code == 401
    assert anon.get("/admin/export/solicitudes.csv", follow_redirects=False).status_code == 303
    h = register(client, "x@x.com")
    client.post("/purchases", headers=h, json={"plan_id": 1, "contact": "<script>alert(1)</script>", "note": "=cmd|' /C calc'!A0"})
    page = admin.get("/admin/solicitudes").text
    assert "<script>alert(1)</script>" not in page and "&lt;script&gt;" in page
    csv_text = admin.get("/admin/export/solicitudes.csv").text
    assert "'=cmd" in csv_text  # sin fórmulas activas en Excel


def test_admin_pages_render_and_plans_editable(client, admin):
    register(client)
    for path in ["/admin", "/admin/solicitudes", "/admin/clientes", "/admin/clientes?f=sinplan&q=ana", "/admin/planes",
                 "/admin/actividad", "/admin/sistema"]:
        r = admin.get(path)
        assert r.status_code == 200, path
        assert "186.242" not in r.text
    admin.post("/admin/plans/create", data={"name": "10 GB", "days": 30, "traffic_gb": 10, "max_devices": 2, "price_cup": 1500}, follow_redirects=False)
    assert "10 GB" in [p["name"] for p in client.get("/plans").json()]
    admin.post("/admin/plans/1/update", data={"name": "1 GB mensual", "days": 30, "traffic_gb": 1, "max_devices": 1, "price_cup": 600, "activo": "0"}, follow_redirects=False)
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
    admin.post(f"/admin/purchases/{rid}/approve", data={"modo": "sumar"}, follow_redirects=False)
    assert sent[-1][1].startswith("Plan activado") and "186." not in sent[-1][2]
    assert mailer.send("a@b.com\nBcc: x@y.com", "s", "t") is False  # cabecera con salto de línea rechazada
