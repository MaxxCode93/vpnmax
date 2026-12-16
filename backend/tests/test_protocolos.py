"""Modos de conexión: AmneziaWG (siempre) y WireGuard estándar (solo si el servidor lo tiene listo)."""
import pytest
from sqlalchemy import select

from app.config import settings
from app.db import SessionLocal
from app.models import Device, Plan, User
from app.subscriptions import grant
from conftest import register

OBFUSCATION = ("Jc", "Jmin", "Jmax", "S1", "S2", "H1", "H2", "H3", "H4")


def _con_plan(client, email="ana@correo.com"):
    headers = register(client, email)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        grant(db, user, db.scalar(select(Plan).where(Plan.name == "1 GB mensual")))
    return headers


def _campos(config: str) -> dict[str, str]:
    out = {}
    for line in config.splitlines():
        if "=" in line and not line.startswith("#"):
            key, value = line.split("=", 1)
            out[key.strip()] = value.strip()
    return out


@pytest.fixture()
def wg_activo(monkeypatch):
    cfg = settings()
    monkeypatch.setattr(cfg, "wg_server_public_key", "CLAVEPUBLICAWG0=")
    return cfg


def _token_interno():
    return {"X-Internal-Token": settings().internal_token}


def test_sin_configurar_solo_hay_amneziawg_y_wireguard_da_503(client):
    h = _con_plan(client)
    assert client.get("/connection/protocols", headers=h).json() == [{"id": "amneziawg", "name": "AmneziaWG"}]
    assert client.get("/connection/wireguard", headers=h).status_code == 503
    # el 503 no debe crear dispositivo ni claves
    with SessionLocal() as db:
        assert db.scalars(select(Device)).all() == []


def test_con_wireguard_listo_el_servidor_lo_ofrece(client, wg_activo):
    h = _con_plan(client)
    ids = [p["id"] for p in client.get("/connection/protocols", headers=h).json()]
    assert ids == ["amneziawg", "wireguard"]


def test_protocolos_exige_sesion(client):
    assert client.get("/connection/protocols").status_code in (401, 403)


def test_config_wireguard_sin_ofuscacion_y_con_subred_propia(client, wg_activo):
    h = _con_plan(client)
    awg = _campos(client.get("/connection/amneziawg", headers=h).text)
    wg_text = client.get("/connection/wireguard", headers=h).text
    wg = _campos(wg_text)

    assert not any(k in wg for k in OBFUSCATION), "WireGuard estándar no lleva parámetros de ofuscación"
    assert any(k in awg for k in OBFUSCATION), "AmneziaWG sí los conserva"

    assert wg["PrivateKey"] == awg["PrivateKey"], "mismas claves del dispositivo en ambos modos"
    assert wg["PublicKey"] == "CLAVEPUBLICAWG0="
    assert wg["Endpoint"].endswith(":51820")
    assert awg["Endpoint"].endswith(":4443")

    ultimo = awg["Address"].split("/")[0].rsplit(".", 1)[1]
    assert wg["Address"] == f"10.66.67.{ultimo}/24"
    assert wg["AllowedIPs"] == "0.0.0.0/0, ::/0"


def test_un_plan_un_dispositivo_sea_cual_sea_el_modo(client, wg_activo):
    h = _con_plan(client)
    assert client.get("/connection/amneziawg?device=movil", headers=h).status_code == 200
    assert client.get("/connection/wireguard?device=movil", headers=h).status_code == 200
    with SessionLocal() as db:
        assert len(db.scalars(select(Device)).all()) == 1
    # el límite del plan (1) también corta un segundo dispositivo por WireGuard
    r = client.get("/connection/wireguard?device=tablet", headers=h)
    assert r.status_code == 409


def test_wireguard_exige_plan_activo(client, wg_activo):
    h = register(client)  # sin plan
    assert client.get("/connection/wireguard", headers=h).status_code == 402


def test_peers_por_protocolo(client, wg_activo):
    h = _con_plan(client)
    awg_ip = _campos(client.get("/connection/amneziawg", headers=h).text)["Address"].split("/")[0]
    ultimo = awg_ip.rsplit(".", 1)[1]

    por_defecto = client.get("/connection/peers", headers=_token_interno()).json()
    assert [p["ip"] for p in por_defecto] == [awg_ip], "sin proto sigue siendo AmneziaWG (compatibilidad)"

    awg = client.get("/connection/peers?proto=amneziawg", headers=_token_interno()).json()
    wg = client.get("/connection/peers?proto=wireguard", headers=_token_interno()).json()
    assert [p["ip"] for p in awg] == [awg_ip]
    assert [p["ip"] for p in wg] == [f"10.66.67.{ultimo}"]
    assert wg[0]["public_key"] == awg[0]["public_key"] and wg[0]["email"] == "ana@correo.com"


def test_peers_wireguard_vacio_si_el_modo_no_esta_listo(client):
    _con_plan(client)
    assert client.get("/connection/peers?proto=wireguard", headers=_token_interno()).json() == []


def test_peers_protocolo_desconocido_y_token(client):
    assert client.get("/connection/peers?proto=otro", headers=_token_interno()).status_code == 400
    assert client.get("/connection/peers?proto=wireguard").status_code == 401
