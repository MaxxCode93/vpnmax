"""IKEv2: el modo existe solo con strongSwan listo; credenciales EAP por dispositivo y peers para el VPS."""
import pytest
from sqlalchemy import select

from app.config import settings
from app.db import SessionLocal
from app.models import Device
from test_protocolos import _con_plan, _token_interno

CA = "-----BEGIN CERTIFICATE-----\nMIIBFAKE\n-----END CERTIFICATE-----"


@pytest.fixture()
def ikev2_activo(monkeypatch, tmp_path):
    ca = tmp_path / "ca.pem"
    ca.write_text(CA + "\n")
    cfg = settings()
    monkeypatch.setattr(cfg, "ikev2_server", "vpn.ejemplo.test")
    monkeypatch.setattr(cfg, "ikev2_ca_file", str(ca))
    return cfg


def test_sin_configurar_no_se_ofrece_y_da_503_sin_crear_dispositivo(client):
    h = _con_plan(client)
    ids = [p["id"] for p in client.get("/connection/protocols", headers=h).json()]
    assert "ikev2" not in ids
    assert client.get("/connection/ikev2", headers=h).status_code == 503
    with SessionLocal() as db:
        assert db.scalars(select(Device)).all() == []


def test_falta_la_ca_y_tampoco_se_ofrece(client, monkeypatch, tmp_path):
    monkeypatch.setattr(settings(), "ikev2_server", "vpn.ejemplo.test")
    monkeypatch.setattr(settings(), "ikev2_ca_file", str(tmp_path / "no-existe.pem"))
    h = _con_plan(client)
    assert "ikev2" not in [p["id"] for p in client.get("/connection/protocols", headers=h).json()]


def test_listo_se_ofrece_y_entrega_el_perfil(client, ikev2_activo):
    h = _con_plan(client)
    ids = [p["id"] for p in client.get("/connection/protocols", headers=h).json()]
    assert ids == ["amneziawg", "ikev2"]
    r = client.get("/connection/ikev2", headers=h)
    assert r.status_code == 200
    body = r.json()
    assert body["server"] == "vpn.ejemplo.test"
    assert body["ca_pem"] == CA
    assert body["username"] and body["password"] and body["identity"] == body["username"]
    assert "ana@correo.com" not in str(body)  # el usuario no revela el correo


def test_las_credenciales_son_estables_entre_llamadas(client, ikev2_activo):
    h = _con_plan(client)
    a = client.get("/connection/ikev2", headers=h).json()
    b = client.get("/connection/ikev2", headers=h).json()
    assert a["username"] == b["username"] and a["password"] == b["password"]


def test_sin_plan_no_hay_perfil(client, ikev2_activo):
    from conftest import register

    h = register(client, "sin@plan.com")
    assert client.get("/connection/ikev2", headers=h).status_code == 402


def test_peers_ikev2_exige_token_y_lista_credenciales(client, ikev2_activo):
    h = _con_plan(client)
    cred = client.get("/connection/ikev2", headers=h).json()
    assert client.get("/connection/peers?proto=ikev2").status_code == 401
    peers = client.get("/connection/peers?proto=ikev2", headers=_token_interno()).json()
    assert peers == [
        {"username": cred["username"], "password": cred["password"], "email": "ana@correo.com", "device": "android"}
    ]


def test_peers_ikev2_omite_dispositivos_sin_credenciales_y_revocados(client, ikev2_activo):
    h = _con_plan(client)
    # solo pidió AmneziaWG: aún no tiene credenciales IKEv2
    client.get("/connection/amneziawg", headers=h)
    assert client.get("/connection/peers?proto=ikev2", headers=_token_interno()).json() == []
    client.get("/connection/ikev2", headers=h)
    assert len(client.get("/connection/peers?proto=ikev2", headers=_token_interno()).json()) == 1
    client.post("/connection/revoke?device=android", headers=h)
    assert client.get("/connection/peers?proto=ikev2", headers=_token_interno()).json() == []


def test_peers_ikev2_vacio_si_el_modo_no_esta_listo(client):
    _con_plan(client)
    assert client.get("/connection/peers?proto=ikev2", headers=_token_interno()).json() == []
