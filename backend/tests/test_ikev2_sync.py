"""Lógica pura del script de sincronización IKEv2.

Las cabeceras de IKE SA y la línea `remote` son salida real de strongSwan 5.9.13; las líneas `in/out ... bytes`
de la CHILD SA son el formato esperado, **sin contrastar** (hay que verlas con un móvil conectado).
"""
import importlib.util
from pathlib import Path

RUTA = Path(__file__).resolve().parents[2] / "server" / "sync" / "ikev2-sync.py"
spec = importlib.util.spec_from_file_location("ikev2_sync", RUTA)
sync = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync)

SALIDA = """\
vpnmax: #3, ESTABLISHED, IKEv2, 1a2b3c4d5e6f7a8b_i 9a8b7c6d5e4f3a2b_r*
  local  'vpn.ejemplo.test' @ 1.2.3.4[4500]
  remote 'u1a2b3c' @ 5.6.7.8[4500] [10.66.68.1]
  AES_CBC-256/HMAC_SHA2_256_128/PRF_HMAC_SHA2_256/MODP_2048
  established 120s ago, rekeying in 13000s
  net: #5, reqid 1, INSTALLED, TUNNEL-in-UDP, ESP:AES_GCM_16-256
    installed 120 s ago, rekeying in 3300 s, expires in 3840 s
    in  c1234567,   1000 bytes,    12 packets,     2s ago
    out c7654321,   2500 bytes,    20 packets,     2s ago
    local  0.0.0.0/0
    remote 10.66.68.1/32
vpnmax: #4, CONNECTING, IKEv2, aaaaaaaaaaaaaaaa_i bbbbbbbbbbbbbbbb_r*
  remote 'otro' @ 9.9.9.9[4500]
vpnmax: #7, ESTABLISHED, IKEv2, cccccccccccccccc_i dddddddddddddddd_r*
  remote 'u9z9z9' @ 8.8.8.8[4500] EAP: 'u9z9z9' [10.66.68.2]
  net: #8, reqid 2, INSTALLED, TUNNEL-in-UDP, ESP:AES_GCM_16-256
    in  c1111111,    100 bytes,     1 packets,     9s ago
    out c2222222,    300 bytes,     2 packets,     9s ago
"""


def test_parse_lee_solo_sesiones_establecidas_y_suma_in_out():
    assert sync.parse_sas(SALIDA) == [
        {"id": "3", "user": "u1a2b3c", "bytes": 3500},
        {"id": "7", "user": "u9z9z9", "bytes": 400},
    ]


def test_parse_si_la_version_añade_eap_manda_ese_usuario():
    texto = "vpnmax: #1, ESTABLISHED, IKEv2, a_i b_r*\n  remote 'ike-id' @ 1.1.1.1[4500] EAP: 'usuario-eap' [10.66.68.1]\n"
    assert sync.parse_sas(texto) == [{"id": "1", "user": "usuario-eap", "bytes": 0}]


def test_parse_sin_sesiones():
    assert sync.parse_sas("") == []


def test_delta_misma_sesion_resta_lo_ya_contado():
    assert sync.delta_for({"id": "3", "bytes": 1000}, {"id": "3", "bytes": 3500}) == 2500


def test_delta_sesion_nueva_o_contador_que_baja_cuenta_todo():
    assert sync.delta_for({"id": "3", "bytes": 1000}, {"id": "9", "bytes": 700}) == 700
    assert sync.delta_for({"id": "3", "bytes": 5000}, {"id": "3", "bytes": 800}) == 800
    assert sync.delta_for(None, {"id": "3", "bytes": 800}) == 800


def test_secretos_ordenados_y_con_el_formato_de_swanctl():
    texto = sync.render_secrets(
        [{"username": "ub", "password": "p2"}, {"username": "ua", "password": "p1"}]
    )
    assert texto.index("eap-ua") < texto.index("eap-ub")
    assert 'secret = "p1"' in texto and texto.rstrip().endswith("}")
