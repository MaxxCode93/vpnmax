#!/usr/bin/env python3
"""Sincroniza los peers de awg0 con las suscripciones y contabiliza el consumo.

Se ejecuta en el VPS cada minuto (systemd timer). No toca la base de datos:
habla con la API en 127.0.0.1:8000 con el token interno.
"""
import json
import os
import subprocess
import urllib.request

API = "http://127.0.0.1:8000"
TOKEN_FILE = "/etc/vpnmax/internal.token"
STATE = "/var/lib/vpnmax/awg-usage.json"
IFACE = "awg0"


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


def awg(*args: str) -> str:
    return subprocess.run(["awg", *args], capture_output=True, text=True, check=False).stdout


def current_peers() -> dict[str, dict]:
    """Parsea `awg show IFACE dump`: una línea por peer con rx/tx acumulados."""
    out = {}
    lines = awg("show", IFACE, "dump").strip().splitlines()
    for line in lines[1:]:
        cols = line.split("\t")
        if len(cols) < 8:
            continue
        out[cols[0]] = {
            "allowed_ips": cols[3],
            "rx": int(cols[5]),
            "tx": int(cols[6]),
        }
    return out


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


def main() -> int:
    desired = {p["public_key"]: p for p in api("/connection/peers")}
    live = current_peers()

    # 1) altas / actualizaciones de IP
    for key, peer in desired.items():
        ip = peer.get("ip")
        if not ip:
            continue
        want = f"{ip}/32"
        if key not in live:
            awg("set", IFACE, "peer", key, "allowed-ips", want)
            print(f"+ peer {peer['email']} {want}")
        elif live[key]["allowed_ips"] != want:
            awg("set", IFACE, "peer", key, "allowed-ips", want)
            print(f"~ peer {peer['email']} -> {want}")

    # 2) bajas: sin plan, vencido o sin saldo
    for key in list(live):
        if key not in desired:
            awg("set", IFACE, "peer", key, "remove")
            print(f"- peer {key[:12]}… retirado")

    # 3) contabilidad: deltas de rx+tx por peer (los contadores se reinician al re-crear el peer)
    state = load_state()
    for key, peer in desired.items():
        now = current_peers().get(key)
        if now is None:
            continue
        prev = state.get(key, {"rx": 0, "tx": 0})
        delta = max(0, now["rx"] - prev["rx"]) + max(0, now["tx"] - prev["tx"])
        state[key] = {"rx": now["rx"], "tx": now["tx"]}
        if delta > 0:
            try:
                res = api(
                    "/connection/usage",
                    {"email": peer["email"], "rx_bytes": delta, "tx_bytes": 0},
                )
                if res:
                    print(f"usage {peer['email']}: +{delta} B (restante {res.get('remaining_gb')} GB)")
            except Exception as exc:
                print(f"usage {peer['email']}: fallo {exc}")
                state[key] = prev  # no perdemos la referencia si la API falló

    save_state(state)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
