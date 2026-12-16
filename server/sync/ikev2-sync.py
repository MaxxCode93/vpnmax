#!/usr/bin/env python3
"""Sincroniza las credenciales IKEv2 (strongSwan) y contabiliza el consumo.

Hermano de wg-sync.py para el modo IKEv2:
  1. pide a /connection/peers?proto=ikev2 quién debe poder conectar (usuario + contraseña EAP),
  2. regenera el archivo de secretos de swanctl y lo recarga solo si cambió,
  3. termina las sesiones IKE de quien ya no está en la lista (sin plan, vencido o sin saldo),
  4. lee los bytes de cada sesión (`swanctl --list-sas`) y manda el delta a /connection/usage.

Se ejecuta en el VPS (systemd timer vpnmax-ikev2-sync.timer). No toca la base de datos: habla con
la API en 127.0.0.1:8000 con el token interno. Si la API falla, sale sin tocar los secretos.

Probado con strongSwan 5.9.13 (Ubuntu 24.04): cabecera de la IKE SA, línea `remote`, `--load-creds --clear`
y `--terminate --ike-id`. SIN probar: las líneas `in/out ... bytes` de la CHILD SA (el entorno de pruebas no
pudo instalar el túnel en el kernel). Contrástalas con `swanctl --list-sas` y un móvil conectado.
"""
import json
import os
import re
import subprocess
import urllib.request

API = "http://127.0.0.1:8000"
TOKEN_FILE = "/etc/vpnmax/internal.token"
STATE = "/var/lib/vpnmax/ikev2-usage.json"
SECRETS_FILE = "/etc/swanctl/conf.d/vpnmax-secrets.conf"
PROTO = "ikev2"

# Línea de una IKE SA (sin sangría):  vpnmax: #3, ESTABLISHED, IKEv2, ...
IKE_RE = re.compile(r"^(\S+): #(\d+), (\S+),")
# Datos del cliente. En strongSwan 5.9 (probado) tras la autenticación EAP el id remoto ya es el usuario:
#   remote 'u1a2b3' @ 5.6.7.8[4500] [10.66.68.1]
# Algunas versiones añaden además  EAP: 'u1a2b3'  (si está, manda).
REMOTE_RE = re.compile(r"^\s+remote '([^']*)'")
EAP_RE = re.compile(r"EAP: '([^']*)'")
# Contadores de una CHILD SA:  in  c1234567,   1234 bytes,    12 packets,  2s ago
BYTES_RE = re.compile(r"^\s+(?:in|out)\s+c[0-9a-f]+,\s+(\d+) bytes")


def token() -> str:
    with open(TOKEN_FILE, encoding="utf-8") as fh:
        return fh.read().strip()


def api(path: str, payload: dict | None = None) -> object:
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(
        API + path,
        data=data,
        headers={"Content-Type": "application/json", "X-Internal-Token": token()},
        method="POST" if payload is not None else "GET",
    )
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode() or "null")


def swanctl(*args: str) -> str:
    return subprocess.run(["swanctl", *args], capture_output=True, text=True, check=False).stdout


def parse_sas(text: str) -> list[dict]:
    """Sesiones establecidas: `{"id": <id único de la IKE SA>, "user": <usuario EAP>, "bytes": in+out}`."""
    sessions: list[dict] = []
    current: dict | None = None
    for line in text.splitlines():
        ike = IKE_RE.match(line)
        if ike:
            current = {"id": ike.group(2), "user": None, "bytes": 0} if ike.group(3) == "ESTABLISHED" else None
            if current is not None:
                sessions.append(current)
            continue
        if current is None:
            continue
        remote = REMOTE_RE.match(line)
        if remote and current["user"] is None:
            eap = EAP_RE.search(line)
            current["user"] = eap.group(1) if eap else remote.group(1)
            continue
        counted = BYTES_RE.match(line)
        if counted:
            current["bytes"] += int(counted.group(1))
    return [s for s in sessions if s["user"]]


def render_secrets(peers: list[dict]) -> str:
    lines = ["# Generado por ikev2-sync.py: no editar a mano.", "secrets {"]
    for peer in sorted(peers, key=lambda p: p["username"]):
        lines += [
            f"  eap-{peer['username']} {{",
            f"    id = {peer['username']}",
            f"    secret = \"{peer['password']}\"",
            "  }",
        ]
    lines.append("}")
    return "\n".join(lines) + "\n"


def write_secrets(content: str) -> bool:
    """Escribe el archivo (0600, de forma atómica). Devuelve `True` si cambió."""
    try:
        with open(SECRETS_FILE, encoding="utf-8") as fh:
            if fh.read() == content:
                return False
    except FileNotFoundError:
        pass
    tmp = SECRETS_FILE + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        fh.write(content)
    os.replace(tmp, SECRETS_FILE)
    return True


def load_state() -> dict:
    try:
        with open(STATE, encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return {}


def save_state(state: dict) -> None:
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    with open(STATE, "w", encoding="utf-8") as fh:
        json.dump(state, fh)


def delta_for(prev: dict | None, session: dict) -> int:
    """Bytes nuevos de una sesión. Si es otra sesión o el contador bajó (rekey), cuenta todo lo leído."""
    if prev and prev.get("id") == session["id"] and session["bytes"] >= prev.get("bytes", 0):
        return session["bytes"] - prev["bytes"]
    return session["bytes"]


def main() -> int:
    peers = api(f"/connection/peers?proto={PROTO}")
    by_user = {p["username"]: p for p in peers}

    # 1) credenciales: altas y bajas en un solo archivo
    if write_secrets(render_secrets(peers)):
        swanctl("--load-creds", "--clear")
        print(f"secretos actualizados ({len(peers)} cuentas)")

    sessions = parse_sas(swanctl("--list-sas"))

    # 2) cortar sesiones de quien ya no tiene derecho (quitar el secreto no cierra una sesión abierta)
    for session in sessions:
        if session["user"] not in by_user:
            swanctl("--terminate", "--ike-id", session["id"])
            print(f"- sesión {session['id']} terminada (sin plan, vencido o sin saldo)")

    # 3) contabilidad: delta por sesión, agrupado por usuario
    state = load_state()
    new_state: dict = {}
    for session in sessions:
        peer = by_user.get(session["user"])
        if peer is None:
            continue
        user = session["user"]
        delta = delta_for(state.get(user), session)
        new_state[user] = {"id": session["id"], "bytes": session["bytes"]}
        if delta > 0:
            try:
                res = api("/connection/usage", {"email": peer["email"], "rx_bytes": delta, "tx_bytes": 0})
                if res:
                    print(f"usage {peer['email']}: +{delta} B (restante {res.get('remaining_gb')} GB)")
            except Exception as exc:
                print(f"usage {peer['email']}: fallo {exc}")
                if user in state:
                    new_state[user] = state[user]  # no perdemos la referencia si la API falló
                else:
                    new_state.pop(user, None)

    save_state(new_state)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
