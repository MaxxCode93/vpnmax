#!/usr/bin/env bash
# Monta IKEv2 (strongSwan) en el VPS de VPN Max. Idempotente: se puede repetir.
#
#   sudo bash instalar-ikev2.sh <IP o nombre del servidor> [--activar]
#
# - <servidor> es lo que irá en IKEV2_SERVER y en el certificado: usa la IP del VPS (lo más simple) o un
#   nombre DNS **sin proxy de Cloudflare** (nube gris): el proxy no deja pasar UDP 500/4500.
# - Sin --activar deja todo preparado pero el modo sigue oculto en la app.
# - Con --activar escribe IKEV2_SERVER en el .env de la API y la reinicia: desde ese momento los
#   usuarios ven el modo IKEv2. Hazlo solo cuando el sync de consumo esté funcionando.
#
# AVISO: escrito sin acceso a un VPS. Probado en Ubuntu 24.04 (strongSwan 5.9): los certificados y la
# carga de swanctl.conf. Sin probar: el arranque como servicio, NAT/firewall y una conexión real.
# Mira el resumen final y las comprobaciones.
set -euo pipefail

SWANCTL_DIR="${SWANCTL_DIR:-/etc/swanctl}"
CA_PUBLICA="${CA_PUBLICA:-/opt/vpnmax/ikev2-ca.pem}"
SUBRED="10.66.68.0/24"
ENV_FILE="${ENV_FILE:-/opt/vpnmax/backend/.env}"
REPO="${REPO:-/opt/vpnmax/src}"

die() { echo "ERROR: $*" >&2; exit 1; }
paso() { echo; echo "== $* =="; }

generar_certificados() {
  local servidor="$1"
  mkdir -p "$SWANCTL_DIR"/{x509ca,x509,private}
  chmod 700 "$SWANCTL_DIR/private"

  if [[ ! -f "$SWANCTL_DIR/private/vpnmax-ca.pem" ]]; then
    echo "Creando la CA (10 años)…"
    pki --gen --type rsa --size 3072 --outform pem > "$SWANCTL_DIR/private/vpnmax-ca.pem"
    pki --self --ca --lifetime 3650 --in "$SWANCTL_DIR/private/vpnmax-ca.pem" \
      --dn "CN=VPN Max CA" --outform pem > "$SWANCTL_DIR/x509ca/vpnmax-ca.pem"
  else
    echo "La CA ya existe: no se toca."
  fi

  # El certificado del servidor se rehace si cambió el nombre/IP (Android exige que coincida).
  local marca="$SWANCTL_DIR/.servidor"
  if [[ ! -f "$SWANCTL_DIR/x509/server.pem" || "$(cat "$marca" 2>/dev/null)" != "$servidor" ]]; then
    echo "Creando el certificado del servidor para: $servidor"
    pki --gen --type rsa --size 3072 --outform pem > "$SWANCTL_DIR/private/server.pem"
    pki --req --type priv --in "$SWANCTL_DIR/private/server.pem" \
      --dn "CN=$servidor" --san "$servidor" --outform pem > "$SWANCTL_DIR/server.csr.pem"
    pki --issue --cacert "$SWANCTL_DIR/x509ca/vpnmax-ca.pem" \
      --cakey "$SWANCTL_DIR/private/vpnmax-ca.pem" --type pkcs10 \
      --in "$SWANCTL_DIR/server.csr.pem" --lifetime 1825 \
      --flag serverAuth --outform pem > "$SWANCTL_DIR/x509/server.pem"
    rm -f "$SWANCTL_DIR/server.csr.pem"
    printf '%s' "$servidor" > "$marca"
  else
    echo "El certificado del servidor ya es el de $servidor."
  fi
  chmod 600 "$SWANCTL_DIR"/private/*.pem
}

escribir_conexion() {
  local servidor="$1"
  mkdir -p "$SWANCTL_DIR/conf.d"
  cat > "$SWANCTL_DIR/conf.d/vpnmax.conf" <<CONF
# Generado por instalar-ikev2.sh. Las contraseñas EAP las mantiene ikev2-sync.py (vpnmax-secrets.conf).
connections {
  vpnmax {
    version = 2
    local_addrs = %any
    pools = vpnmax-pool
    fragmentation = yes
    mobike = yes
    dpd_delay = 30s
    send_certreq = no
    unique = replace
    local {
      auth = pubkey
      certs = server.pem
      id = $servidor
    }
    remote {
      auth = eap-mschapv2
      eap_id = %any
    }
    children {
      net {
        local_ts = 0.0.0.0/0
        start_action = none
        dpd_action = clear
      }
    }
  }
}
pools {
  vpnmax-pool {
    addrs = $SUBRED
    dns = 1.1.1.1, 9.9.9.9
  }
}
CONF
  # El archivo de secretos debe existir aunque aún no haya usuarios.
  [[ -f "$SWANCTL_DIR/conf.d/vpnmax-secrets.conf" ]] || \
    (umask 077; printf 'secrets {\n}\n' > "$SWANCTL_DIR/conf.d/vpnmax-secrets.conf")
  chmod 600 "$SWANCTL_DIR/conf.d/vpnmax-secrets.conf"
}

interfaz_salida() {
  ip -4 route show default | awk '{for (i=1;i<NF;i++) if ($i=="dev") {print $(i+1); exit}}'
}

principal() {
  [[ $EUID -eq 0 ]] || die "ejecútalo como root (sudo)"
  local servidor="${1:-}"; local activar="no"
  [[ -n "$servidor" ]] || die "uso: instalar-ikev2.sh <IP o nombre del servidor> [--activar]"
  [[ "${2:-}" == "--activar" ]] && activar="si"
  local wan; wan="$(interfaz_salida)"; [[ -n "$wan" ]] || die "no encuentro la interfaz de salida a internet"

  paso "1/6 Paquetes"
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -q
  # Sin el metapaquete `strongswan`: arrastra strongswan-starter (el demonio antiguo), que choca con charon-systemd.
  apt-get install -y -q strongswan-pki strongswan-swanctl charon-systemd \
    libcharon-extauth-plugins libcharon-extra-plugins libstrongswan-extra-plugins iptables

  paso "2/6 CA y certificado del servidor"
  generar_certificados "$servidor"
  install -d -m 755 "$(dirname "$CA_PUBLICA")"
  install -m 644 "$SWANCTL_DIR/x509ca/vpnmax-ca.pem" "$CA_PUBLICA"
  echo "CA pública para la API: $CA_PUBLICA"

  paso "3/6 Conexión IKEv2"
  escribir_conexion "$servidor"
  # Un solo demonio puede usar UDP 500/4500: charon-systemd (strongswan.service), no el starter antiguo.
  systemctl disable --now strongswan-starter 2>/dev/null || true
  systemctl enable strongswan
  systemctl restart strongswan
  sleep 2
  swanctl --load-all

  paso "4/6 Reenvío, NAT y firewall (interfaz de salida: $wan)"
  echo "net.ipv4.ip_forward=1" > /etc/sysctl.d/99-vpnmax.conf
  sysctl -q -p /etc/sysctl.d/99-vpnmax.conf
  cat > /etc/systemd/system/vpnmax-ikev2-nat.service <<UNIT
[Unit]
Description=VPN Max: NAT y reenvío para IKEv2 ($SUBRED)
After=network-online.target

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/sh -c 'iptables -t nat -C POSTROUTING -s $SUBRED -o $wan -j MASQUERADE 2>/dev/null || iptables -t nat -A POSTROUTING -s $SUBRED -o $wan -j MASQUERADE'
ExecStart=/bin/sh -c 'iptables -C FORWARD -s $SUBRED -j ACCEPT 2>/dev/null || iptables -I FORWARD 1 -s $SUBRED -j ACCEPT'
ExecStart=/bin/sh -c 'iptables -C FORWARD -d $SUBRED -m state --state RELATED,ESTABLISHED -j ACCEPT 2>/dev/null || iptables -I FORWARD 1 -d $SUBRED -m state --state RELATED,ESTABLISHED -j ACCEPT'
ExecStart=/bin/sh -c 'iptables -t mangle -C FORWARD -s $SUBRED -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --clamp-mss-to-pmtu 2>/dev/null || iptables -t mangle -A FORWARD -s $SUBRED -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --clamp-mss-to-pmtu'
ExecStop=/bin/sh -c 'iptables -t nat -D POSTROUTING -s $SUBRED -o $wan -j MASQUERADE 2>/dev/null || true'
ExecStop=/bin/sh -c 'iptables -D FORWARD -s $SUBRED -j ACCEPT 2>/dev/null || true'
ExecStop=/bin/sh -c 'iptables -D FORWARD -d $SUBRED -m state --state RELATED,ESTABLISHED -j ACCEPT 2>/dev/null || true'
ExecStop=/bin/sh -c 'iptables -t mangle -D FORWARD -s $SUBRED -p tcp --tcp-flags SYN,RST SYN -j TCPMSS --clamp-mss-to-pmtu 2>/dev/null || true'

[Install]
WantedBy=multi-user.target
UNIT
  systemctl daemon-reload
  systemctl enable --now vpnmax-ikev2-nat.service
  if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
    ufw allow 500/udp
    ufw allow 4500/udp
    ufw allow proto esp from any to any || echo "AVISO: tu ufw no acepta 'proto esp'; solo hace falta si hay clientes sin NAT."
  else
    echo "ufw no está activo: abre tú UDP 500 y 4500 si usas otro firewall."
  fi

  paso "5/6 Sincronización de credenciales y consumo"
  if [[ -f "$REPO/server/sync/ikev2-sync.py" && -f /etc/vpnmax/internal.token ]]; then
    install -m 755 "$REPO/server/sync/ikev2-sync.py" /opt/vpnmax/ikev2-sync.py
    install -m 644 "$REPO/server/systemd/vpnmax-ikev2-sync.service" "$REPO/server/systemd/vpnmax-ikev2-sync.timer" /etc/systemd/system/
    systemctl daemon-reload
    systemctl enable --now vpnmax-ikev2-sync.timer
    echo "Timer activo (cada 20 s)."
  else
    echo "AVISO: falta $REPO/server/sync/ikev2-sync.py o /etc/vpnmax/internal.token."
    echo "       Haz 'git pull' en $REPO y repite el script (es seguro repetirlo)."
  fi

  paso "6/6 Activar el modo en la API"
  if [[ "$activar" == "si" ]]; then
    [[ -f "$ENV_FILE" ]] || die "no encuentro $ENV_FILE"
    if grep -q '^IKEV2_SERVER=' "$ENV_FILE"; then
      sed -i "s|^IKEV2_SERVER=.*|IKEV2_SERVER=$servidor|" "$ENV_FILE"
    else
      printf '\n# IKEv2 (strongSwan)\nIKEV2_SERVER=%s\n' "$servidor" >> "$ENV_FILE"
    fi
    systemctl restart vpnmax-api
    echo "Modo IKEv2 ACTIVADO: IKEV2_SERVER=$servidor"
  else
    echo "Sin activar. Para que la app lo ofrezca: añade IKEV2_SERVER=$servidor a $ENV_FILE y reinicia vpnmax-api"
    echo "(o repite este script con --activar)."
  fi

  cat <<RESUMEN

Listo. Comprobaciones:
  systemctl status strongswan --no-pager          # activo
  swanctl --list-conns                            # debe listar 'vpnmax'
  swanctl --list-certs                            # el certificado del servidor
  ss -lunp | grep -E ':(500|4500)'                # charon escuchando
  systemctl start vpnmax-ikev2-sync.service && journalctl -u vpnmax-ikev2-sync -n 20 --no-pager
Con un móvil conectado: swanctl --list-sas (compara con backend/tests/test_ikev2_sync.py).
RESUMEN
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then
  principal "$@"
fi
