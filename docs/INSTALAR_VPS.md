# Montar el servidor de VPN Max en un VPS nuevo (guía paso a paso)

Esta guía deja un VPS nuevo igual al servidor actual: la **API** que usan la app y la web, los
túneles **AmneziaWG** y **WireGuard**, la **web**, y (opcional) el **correo**.

Todo se hace como `root` por SSH, copiando y pegando. Donde veas algo entre `< >`, cámbialo por
lo tuyo. Tiempo aproximado: 1–2 horas.

La carpeta `server/` del repo trae ya los archivos de configuración listos para copiar.

---

## 0. Antes de empezar: ten a mano estos datos

| Dato | En el servidor actual | El tuyo |
|---|---|---|
| `<DOMINIO>` | `rhasoft.tech` | |
| `<IP>` | `186.242.208.72` | |
| `<EMAIL_ADMIN>` | `maxgit93@gmail.com` (avisos de la API) | |
| `<EMAIL_SOPORTE>` | `soporte@rhasoft.tech` | |

Qué puertos usa el servidor:

| Puerto | Para qué |
|---|---|
| 22/tcp | SSH |
| 80 y 443/tcp | nginx: web y API por dominio (certificado Let's Encrypt) |
| 8443/tcp | API por IP, con certificado propio (es lo que usa la app Android) |
| 443/udp | OpenVPN (solo si lo usas; es el método antiguo) |
| 4443/udp | AmneziaWG (modo por defecto de la app) |
| 51820/udp | WireGuard estándar |
| 25, 465, 587, 110, 143, 993, 995 | correo (solo si instalas iRedMail) |

---

## 1. DNS en Cloudflare (5 min)

En el panel de Cloudflare de `<DOMINIO>` → **DNS** → añade (o revisa) estos registros:

| Tipo | Nombre | Valor | Nube |
|---|---|---|---|
| A | `api` | `<IP>` | **gris (DNS only)** |
| A | `vpnmax` | `<IP>` | gris al principio (para el certificado) |
| A | `mail` | `<IP>` | gris (solo si vas a instalar correo) |

- **Nube gris** = la conexión va directa al VPS. Es lo que necesitan `api` y, al principio,
  `vpnmax` (Let's Encrypt tiene que llegar al VPS para dar el certificado).
- Si el dominio raíz y `www` ya apuntan a donde quieras, no los toques.
- La web (`vpnmax`) puede ponerse luego en **nube naranja** (proxy de Cloudflare) sin problema.
- Si instalas correo, después añadirás 3 registros TXT (SPF, DKIM, DMARC) que te dirá iRedMail.

Comprueba desde tu PC: `ping api.<DOMINIO>` debe responder `<IP>`.

---

## 2. Preparar el VPS (10 min)

```bash
ssh root@<IP>

apt update && apt upgrade -y

# Permitir que el servidor reenvíe tráfico (necesario para los túneles)
echo "net.ipv4.ip_forward=1" > /etc/sysctl.d/99-vpnmax.conf
sysctl --system

# Programas que hacen falta
apt install -y git curl nginx certbot python3-venv python3-pip iptables wireguard wireguard-tools

# Carpeta para los retos de Let's Encrypt
mkdir -p /opt/www/well_known
```

---

## 3. Correo con iRedMail (opcional pero recomendado hacerlo ahora)

iRedMail instala el servidor de correo (Postfix, Dovecot, Webmail) **y además** nginx, MariaDB y
PHP. Si lo haces, hazlo **antes** de configurar nginx.

```bash
cd /root
wget https://github.com/iredmail/iRedMail/archive/refs/tags/1.8.11.tar.gz
tar xzf 1.8.11.tar.gz && cd iRedMail-1.8.11
bash iRedMail.sh
```

Durante la instalación responde:

- Carpeta de buzones: deja la que propone.
- Servidor web: **nginx**.
- Base de datos: **MariaDB**.
- Capa de almacén: la que propone por defecto.
- Contraseña de `root` de MySQL: apúntala.
- Dominio: `<DOMINIO>`.
- Contraseña de `postmaster@<DOMINIO>`: apúntala.
- ¿Instalar SOGo? **no**. ¿iRedAdmin? **sí**. ¿Roundcube? **sí**. ¿Netdata? **sí**.

Cuando termine, reinicia: `reboot`.

Después, desde **https://mail.<DOMINIO>/iredadmin** crea los buzones que uses
(p. ej. `soporte@<DOMINIO>`) y publica en Cloudflare los TXT de SPF, DKIM y DMARC que indique
iRedMail (están en `/root/iRedMail-1.8.11/iRedMail.tips`).

> Si **no** quieres correo, salta este paso: en el paso 4 instala `mariadb-server` y `nginx`
> (ya tienes nginx del paso 2). El correo solo hace falta para el aviso de compras y la
> dirección de soporte; sin él la app y la web funcionan igual.

---

## 4. Base de datos de la API

Entra en MaríaDB: `mysql` (si instalaste iRedMail) o `mariadb` y ejecuta:

```sql
CREATE DATABASE IF NOT EXISTS vpnmax CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'vpnmax'@'127.0.0.1' IDENTIFIED BY 'PON_AQUI_UNA_CLAVE_LARGA';
GRANT ALL PRIVILEGES ON vpnmax.* TO 'vpnmax'@'127.0.0.1';
FLUSH PRIVILEGES;
```

---

## 5. Preparar los túneles (AmneziaWG y WireGuard)

### 5.a AmneziaWG (modo por defecto de la app)

Los programas de AmneziaWG (`awg`, `awg-quick`, `amneziawg-go`) se copian del servidor actual así:

```bash
scp root@186.242.208.72:/usr/local/bin/{awg,awg-quick,amneziawg-go} /usr/local/bin/
chmod +x /usr/local/bin/{awg,awg-quick,amneziawg-go}
```

(Si no tienes el servidor viejo: se compilan desde https://github.com/amnezia-vpn/amneziawg-go
y https://github.com/amnezia-vpn/amneziawg-tools.)

Crea la clave del servidor y su archivo de configuración:

```bash
mkdir -p /etc/amnezia/amneziawg && chmod 700 /etc/amnezia/amneziawg
wg genkey | tee /etc/amnezia/amneziawg/server.key | wg pubkey
# ↑ apunta la clave pública que sale: va en AWG_SERVER_PUBLIC_KEY (paso 6)
chmod 600 /etc/amnezia/amneziawg/server.key

cp /opt/vpnmax/src/server/amneziawg/awg0.conf.example /etc/amnezia/amneziawg/awg0.conf
sed -i "s|<PRIVATE_KEY>|$(cat /etc/amnezia/amneziawg/server.key)|" /etc/amnezia/amneziawg/awg0.conf
chmod 600 /etc/amnezia/amneziawg/awg0.conf

# Servicio (systemd) para arrancar awg0
cp /opt/vpnmax/src/server/systemd/awg-quick@.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now awg-quick@awg0
```

Comprueba: `awg show awg0` (debe aparecer `interface: awg0`, puerto 4443) y
`ip -br addr show awg0` (debe tener `10.66.66.1/24`).

> `awg0.conf.example` usa los mismos parámetros de ofuscación (`Jc`, `Jmin`…) que la API en su
> `.env` (`AWG_PARAMS`). Si cambias uno, cambia el otro.

### 5.b WireGuard estándar

```bash
wg genkey | tee /etc/wireguard/wg0.key | wg pubkey > /etc/wireguard/wg0.pub
chmod 600 /etc/wireguard/wg0.key /etc/wireguard/wg0.pub
# ↑ la clave pública está en /etc/wireguard/wg0.pub: va en WG_SERVER_PUBLIC_KEY (paso 6)

cp /opt/vpnmax/src/server/wireguard/wg0.conf.example /etc/wireguard/wg0.conf
sed -i "s|<PRIVATE_KEY>|$(cat /etc/wireguard/wg0.key)|" /etc/wireguard/wg0.conf
chmod 600 /etc/wireguard/wg0.conf

systemctl enable --now wg-quick@wg0
```

Comprueba: `wg show wg0` (puerto 51820) y `ip -br addr show wg0` (`10.66.67.1/24`).

> El modo WireGuard solo aparece en la app cuando `WG_SERVER_PUBLIC_KEY` está rellena.
> Si lo dejas vacía, los usuarios solo ven AmneziaWG (así es como se empezó).

---

## 6. Código y API de VPN Max

```bash
# Usuario sin shell para la API
useradd --system --create-home --home-dir /opt/vpnmax --shell /usr/sbin/nologin vpnmax 2>/dev/null || true

# Código (repo público)
git clone https://github.com/MaxxCode93/vpnmax.git /opt/vpnmax/src

# La API se instala en /opt/vpnmax/backend
mkdir -p /opt/vpnmax/backend
cp -r /opt/vpnmax/src/backend/. /opt/vpnmax/backend/
cd /opt/vpnmax/backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Scripts que sincronizan los peers de los túneles
cp /opt/vpnmax/src/server/sync/awg-sync.py /opt/vpnmax/awg-sync.py
cp /opt/vpnmax/src/server/sync/wg-sync.py /opt/vpnmax/wg-sync.py
chmod 755 /opt/vpnmax/awg-sync.py /opt/vpnmax/wg-sync.py
```

### El archivo `.env` (la configuración de la API)

Créalo en `/opt/vpnmax/backend/.env`. Rellena lo tuyo; deja lo demás tal cual:

```bash
cat > /opt/vpnmax/backend/.env <<'EOF'
DATABASE_URL=mysql+pymysql://vpnmax:LA_CLAVE_QUE_PUSISTE_EN_EL_PASO_4@127.0.0.1:3306/vpnmax
JWT_SECRET=CAMBIA_ESTO_POR_64_CARACTERES_ALEATORIOS
JWT_ALGORITHM=HS256
ACCESS_TOKEN_MINUTES=60
REFRESH_TOKEN_DAYS=30

# OpenVPN (solo si lo usas; ver sección 11)
OVPN_TEMPLATE_DIR=/opt/vpnmax/ovpn
OVPN_HOST=<IP>
OVPN_PORT=443

# AmneziaWG (clave pública del paso 5.a)
AWG_ENDPOINT=<IP>
AWG_PORT=4443
AWG_SERVER_PUBLIC_KEY=<LA_CLAVE_PUBLICA_QUE_IMPRIMIO_wg_pubkey>
AWG_SUBNET=10.66.66
AWG_PARAMS=Jc=4,Jmin=40,Jmax=70,S1=86,S2=574,H1=1234567,H2=2345678,H3=3456789,H4=4567890

# WireGuard (clave pública del paso 5.b; vacía = modo oculto)
WG_ENDPOINT=<IP>
WG_PORT=51820
WG_SUBNET=10.66.67
WG_SERVER_PUBLIC_KEY=<CONTENIDO_DE_/etc/wireguard/wg0.pub>

# Clave interna: la usan los scripts de sincronización y los endpoints internos
INTERNAL_TOKEN=CAMBIA_ESTO_POR_OTRA_CADENA_LARGA

# Panel de administración: ya no hay usuario/clave aparte (W8).
# El rol se da con:  sudo -u vpnmax .venv/bin/python -m app.admin admin correo@ejemplo.com

# Correo saliente (127.0.0.1:25 sin TLS si instalaste iRedMail; vacío = no envía)
SMTP_HOST=127.0.0.1
SMTP_PORT=25
SMTP_SECURITY=none
SMTP_USER=
SMTP_PASSWORD=
MAIL_FROM="VPN Max <no-reply@<DOMINIO>>"
ADMIN_NOTIFY_EMAIL=<EMAIL_ADMIN>
SUPPORT_EMAIL=<EMAIL_SOPORTE>

# Web (CORS): dominios desde los que el navegador puede llamar a la API
WEB_ORIGINS=https://vpnmax.<DOMINIO>,http://localhost:5173
WEB_COOKIE_SAMESITE=lax
EOF

# Ojo: deja el archivo en propiedad del usuario vpnmax y sin lectura para otros
chown -R vpnmax:vpnmax /opt/vpnmax/backend
chmod 600 /opt/vpnmax/backend/.env
```

Dos secretos fáciles de generar:

```bash
# JWT_SECRET
python3 -c "import secrets; print(secrets.token_urlsafe(48))"
# INTERNAL_TOKEN
python3 -c "import secrets; print(secrets.token_hex(24))"
```

### Cuenta de administración (W7/W8)

Ya no hay usuario/clave aparte para el panel: el panel es la web (`https://vpnmax.rhasoft.tech`) y entra
quien tenga `users.is_admin = true`. Para marcar la primera cuenta:

```bash
cd /opt/vpnmax/backend
sudo -u vpnmax .venv/bin/python -m app.admin admin TU_CORREO@ejemplo.com
```

El `/opt/vpnmax/admin.hash` del panel HTML antiguo ya no se usa (se puede borrar). `/admin` en la API
redirige a la web.

### El archivo del token interno (para los scripts de sincronización)

```bash
install -d -m 700 /etc/vpnmax
printf '%s' 'EL_MISMO_INTERNAL_TOKEN_QUE_PUSISTE_EN_EL_ENV' > /etc/vpnmax/internal.token
chmod 600 /etc/vpnmax/internal.token
```

### Servicio `vpnmax-api` y arranque

```bash
cp /opt/vpnmax/src/server/systemd/vpnmax-api.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now vpnmax-api

# Crea las tablas, las columnas nuevas y tres planes de ejemplo (1/3/5 GB). Se puede repetir.
cd /opt/vpnmax/backend && sudo -u vpnmax .venv/bin/python -m app.seed   # desde esa carpeta, si no no encuentra el módulo "app"

# Comprobación: debe responder {"status":"ok"}
curl -s http://127.0.0.1:8000/health
```

---

## 7. nginx y certificados

Primero el certificado de Let's Encrypt (necesita que el DNS ya apunte al VPS):

```bash
# Si NO instalaste iRedMail, crea antes un vhost mínimo para el reto HTTP:
# (si instalaste iRedMail ya existe /etc/nginx/sites-enabled/00-default.conf que lo hace)
cat > /etc/nginx/snippets/acme-challenge.conf <<'EOF'
location ^~ /.well-known/acme-challenge/ {
    root /opt/www/well_known;
    default_type text/plain;
    try_files $uri =404;
}
EOF

nginx -t && systemctl reload nginx

certbot certonly --webroot -w /opt/www/well_known --cert-name <DOMINIO> \
  -d <DOMINIO> -d www.<DOMINIO> -d api.<DOMINIO> -d vpnmax.<DOMINIO>
```

Copia los vhosts del repo y adapta el dominio y la IP:

```bash
cp /opt/vpnmax/src/server/nginx/acme-challenge.conf /etc/nginx/snippets/
cp /opt/vpnmax/src/server/nginx/cloudflare-realip.conf /etc/nginx/snippets/

cd /opt/vpnmax/src/server/nginx/sites-available
sed -i "s/rhasoft\.tech/<DOMINIO>/g; s/186\.242\.208\.72/<IP>/g" api.rhasoft.tech.conf vpnmax.rhasoft.tech.conf api-ip.conf

cp api.rhasoft.tech.conf vpnmax.rhasoft.tech.conf api-ip.conf /etc/nginx/sites-available/
ln -sf /etc/nginx/sites-available/api.rhasoft.tech.conf /etc/nginx/sites-enabled/
ln -sf /etc/nginx/sites-available/vpnmax.rhasoft.tech.conf /etc/nginx/sites-enabled/
ln -sf /etc/nginx/sites-available/api-ip.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

Qué hace cada vhost:

- `api.<DOMINIO>` (443) → entrega las peticiones a la API en `127.0.0.1:8000` (usado por la web).
- `vpnmax.<DOMINIO>` (443) → sirve la web en `/var/www/vpnmax` (la web usa rutas de React:
  cualquier dirección desconocida cae en `index.html`).
- `api-ip.conf` (8443) → la API por IP con certificado propio. **Es el que usa la app Android.**

El certificado propio del 8443 (la app lo comprueba por pin):

```bash
mkdir -p /etc/ssl/vpnmax
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 \
  -keyout /etc/ssl/vpnmax/api.key -out /etc/ssl/vpnmax/api.crt \
  -subj "/CN=<IP>" -addext "subjectAltName=IP:<IP>"
chmod 600 /etc/ssl/vpnmax/api.key
nginx -t && systemctl reload nginx
```

> **Importante si cambias este certificado:** la app Android lo tiene “clavado” (pin). Hay que
> actualizar en el repo `TlsPinning.kt` (`API_SPKI_SHA256`), `res/raw/api_cert.pem` y
> `network_security_config.xml`, y publicar una app nueva. El pin se calcula con:
> ```bash
> openssl x509 -in /etc/ssl/vpnmax/api.crt -pubkey -noout \
>   | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | openssl enc -base64
> ```

Comprobaciones:

```bash
curl -s https://api.<DOMINIO>/health          # {"status":"ok"}
curl -sk https://<IP>:8443/health             # {"status":"ok"}
```

---

## 8. Sincronización de peers y consumo

Los scripts piden a la API la lista de dispositivos con plan activo, los ponen en el túnel y
mandan el consumo. Se ejecutan cada minuto con un timer de systemd.

```bash
cp /opt/vpnmax/src/server/systemd/vpnmax-awg-sync.service /etc/systemd/system/
cp /opt/vpnmax/src/server/systemd/vpnmax-awg-sync.timer   /etc/systemd/system/
cp /opt/vpnmax/src/server/systemd/vpnmax-wg-sync.service  /etc/systemd/system/
cp /opt/vpnmax/src/server/systemd/vpnmax-wg-sync.timer    /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now vpnmax-awg-sync.timer vpnmax-wg-sync.timer

# Forzar una pasada y ver qué hace
systemctl start vpnmax-awg-sync.service vpnmax-wg-sync.service
journalctl -u vpnmax-awg-sync -u vpnmax-wg-sync -n 20 --no-pager
```

Deben aparecer líneas `+ peer <correo> 10.66.66.x/32` (AmneziaWG) y `10.66.67.x/32` (WireGuard)
cuando hay usuarios con plan activo. Se ven con `awg show awg0` y `wg show wg0`.

---

## 9. La web (W2: entrar y panel de cuenta)

```bash
# Node 22 (si no está)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt install -y nodejs

cd /opt/vpnmax/src/web
npm ci
npm run build

# Publicar
mkdir -p /var/www/vpnmax
rsync -a --delete dist/ /var/www/vpnmax/
chown -R www-data:www-data /var/www/vpnmax
```

Abre `https://vpnmax.<DOMINIO>`: debe salir la pantalla "VPN Max" con Entrar / Crear cuenta.
(La web llama a `https://api.<DOMINIO>` — que ya está configurada en el build.)

Alternativa rápida: copiar `/var/www/vpnmax` del servidor viejo con `scp -r`.

---

## 10. Seguridad básica

```bash
apt install -y fail2ban
systemctl enable --now fail2ban
# (iRedMail ya deja sus jails de sshd/postfix/dovecot; basta con lo anterior si no instaló correo)
```

Opcional, muy recomendable en un servidor con IP pública:

```bash
# Solo SSH y los puertos que uses
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 8443/tcp
ufw allow 4443/udp && ufw allow 51820/udp && ufw allow 443/udp
ufw enable

# SSH sin contraseñas (solo clave): primero asegúrate de entrar con tu clave
sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl reload ssh
```

---

## 11. Comprobaciones finales (checklist)

| Comando | Resultado que esperas |
|---|---|
| `systemctl is-active vpnmax-api nginx awg-quick@wg0 wg-quick@wg0` | `active` en todas |
| `curl -s http://127.0.0.1:8000/health` | `{"status":"ok"}` |
| `curl -s https://api.<DOMINIO>/health` | `{"status":"ok"}` |
| `curl -sk https://<IP>:8443/health` | `{"status":"ok"}` |
| `curl -sI https://vpnmax.<DOMINIO>` | `HTTP/2 200` |
| `awg show awg0` | interfaz, puerto 4443 y los peers con plan |
| `wg show wg0` | interfaz, puerto 51820 y los peers con plan |
| `systemctl list-timers 'vpnmax-*'` | dos timers activos (awg y wg) |
| Registro en `https://vpnmax.<DOMINIO>/registro` | entra a `/cuenta` sin errores |
| Un usuario con plan activo pide config en la app | conecta y aparece `latest handshake` en `wg show wg0` |

---

## 12. Mantenimiento del día a día

- **Actualizaciones**: `apt update && apt upgrade -y`.
- **Certificado**: `certbot` lo renueva solo (`systemctl list-timers certbot.timer`). Si añades un
  nombre nuevo: repite el `certbot certonly --webroot ... --expand -d ...`.
- **Actualizar el código**:
  ```bash
  cd /opt/vpnmax/src && git pull
  rsync -a --exclude=.env --exclude=.venv --exclude=__pycache__ backend/ /opt/vpnmax/backend/
  systemctl restart vpnmax-api
  ```
  y si cambió la web: repetir el `npm ci && npm run build` y el `rsync` a `/var/www/vpnmax`.
- **Copias**: guarda `/opt/vpnmax/backend/.env`, `/etc/vpnmax/internal.token`,
  `/etc/amnezia/amneziawg/`, `/etc/wireguard/`, `/etc/ssl/vpnmax/` y un
  volcado de la base de datos (`mysqldump vpnmax > vpnmax.sql`).
- **Panel de admin**: `https://vpnmax.<DOMINIO>` → pestaña **Admin** (aprobar compras, usuarios, planes).

---

## 13. Atajo: copiar del servidor actual

Si tienes acceso al VPS viejo, esto ahorra casi todo lo anterior:

```bash
# En el VPS nuevo:
scp -r root@186.242.208.72:/opt/vpnmax/backend/{app,requirements.txt,pytest.ini} /opt/vpnmax/backend/
scp -r root@186.242.208.72:/etc/amnezia/amneziawg /etc/amnezia/
scp -r root@186.242.208.72:/etc/wireguard/wg0.conf /etc/wireguard/
scp -r root@186.242.208.72:/etc/systemd/system/{vpnmax-api.service,vpnmax-awg-sync.*,vpnmax-wg-sync.*,awg-quick@.service} /etc/systemd/system/
scp -r root@186.242.208.72:/usr/local/bin/{awg,awg-quick,amneziawg-go} /usr/local/bin/
scp -r root@186.242.208.72:/opt/vpnmax/{awg-sync.py,wg-sync.py} /opt/vpnmax/
scp -r root@186.242.208.72:/etc/vpnmax /etc/
scp -r root@186.242.208.72:/etc/ssl/vpnmax /etc/ssl/
```
Y en el viejo, un volcado de la base de datos que restauras en el nuevo:
```bash
mysqldump vpnmax > /tmp/vpnmax.sql   # y luego: scp, y mysql vpnmax < vpnmax.sql
```
Ojo con las IPs en `.env`, nginx y `wg0.conf` (cambiar `<IP>` vieja por la nueva) y con el
certificado de Let's Encrypt (emitirlo de nuevo en el VPS nuevo: paso 7).

---

## 14. IKEv2 (modo opcional, Android 11+)

El código de IKEv2 ya está en el repo (backend y app). En el servidor hace falta strongSwan, y **hasta que pongas
`IKEV2_SERVER` en el `.env` la app no lo ofrece**. Todo lo hace un script:

```bash
cd /opt/vpnmax/src && git pull
# Prepara todo con el modo aún OCULTO (usa la IP del VPS, o un nombre DNS sin proxy de Cloudflare):
sudo bash server/ikev2/instalar-ikev2.sh <IP_DEL_VPS>
# Cuando el sync de consumo funcione y hayas probado con un móvil, actívalo:
sudo bash server/ikev2/instalar-ikev2.sh <IP_DEL_VPS> --activar
```

Abre UDP 500 y 4500 (el script lo hace si usas `ufw`). Detalles y pruebas pendientes: `docs/PLAN_PROTOCOLOS.md` §7b.

OpenVPN (puerto 443/udp) es el método antiguo: si no lo usas, no hace falta montarlo (la app
usa AmneziaWG y WireGuard). Si lo usas, cópialo del servidor viejo: `/etc/openvpn/server/` y
`/opt/vpnmax/ovpn/client.tpl` (ver `server/openvpn/client.tpl.example`).
