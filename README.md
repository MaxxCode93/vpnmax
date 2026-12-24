# VPN Max

Servicio de VPN propio (cliente Android + API + panel de administración) para vender planes prepago.
Paquete Android `cu.maxwell.vpnmax`. Todo en español, incluidos commits y documentación.

> **Estado: F0–F1 cerrado y funcionando en producción de pruebas.**
> Hay un túnel AmneziaWG operativo, cuotas medidas y corte automático, panel admin web y APK firmado
> publicado en cada push. Lo que falta está en la sección [Roadmap](#roadmap).

## Arquitectura

```
        ┌─────────────────────────── app Android (Compose) ───────────────────────────┐
        │ login → tokens cifrados · estado del túnel · un dispositivo por suscripción  │
        └───────────────┬──────────────────────────────────────────────┬─────────────┘
                        │ HTTPS 8443 (certificado propio + pin)        │ UDP 4443
                        ▼                                              ▼
   nginx ── proxy ──► FastAPI (127.0.0.1:8000)                 AmneziaWG (awg0 10.66.66.0/24)
                        │                                              ▲
                        ├─ MariaDB (127.0.0.1:3306)                    │  peers añadidos/retirados
                        └─ API admin /admin/api/* (panel en la web)     │  según suscripción y cuota
                                                                       │
                              vpnmax-awg-sync.timer (cada 60 s) ───────┘
                              · sincroniza peers de awg0
                              · suma consumo a /connection/usage
```

Reglas del negocio: el pago y el alta son **manuales**. Al comprar otro plan **se suman GB y días** al
plan activo. Cuando vence o se agota la cuota, el sincronizador **retira el peer** del servidor.

## Planes

| Plan | Tráfico | Días | Precio | Dispositivos |
|---|---|---|---|---|
| 1 GB mensual | 1 GB | 30 | 500 CUP | 1 |
| 3 GB mensual | 3 GB | 30 | 700 CUP | 1 |
| 5 GB mensual | 5 GB | 30 | 1000 CUP | 1 |
| Ilimitado | — | sin vencimiento | a mano | 1 |

## API

| Método | Ruta | Quién | Qué hace |
|---|---|---|---|
| POST | `/auth/register` | público | crea la cuenta y devuelve tokens |
| POST | `/auth/login` | público | login (argon2id) · 429 tras 5 fallos en 10 min |
| POST | `/auth/refresh` | token | renueva el par de tokens |
| GET | `/me` | token | correo, plan, caducidad (UTC con `Z`), GB usados/restantes, `devices_used`, `unlimited` (solo access token) |
| GET | `/plans` | público | catálogo con precios en CUP |
| GET | `/connection/profile` | token | perfil OpenVPN (respaldo de escritorio; la app ya no lo ofrece) |
| GET | `/connection/protocols` | token | modos de conexión que el servidor ofrece ahora (`amneziawg`, y `wireguard` si está listo) |
| GET | `/connection/amneziawg` | token | **config del túnel de este dispositivo** (claves + IP fija) |
| GET | `/connection/wireguard` | token | config WireGuard estándar del mismo dispositivo (503 si el modo no está listo) |
| POST | `/connection/authenticate` | interno | valida usuario/clave para OpenVPN |
| POST | `/connection/usage` | interno | suma el consumo de una sesión |
| GET | `/connection/peers?proto=` | interno | peers que deben existir en `awg0` (por defecto) o `wg0` |

Los endpoints internos exigen la cabecera `X-Internal-Token` (valor en `.env` y `/etc/vpnmax/internal.token`).

## Panel de administración

Entra a `https://vpnmax.rhasoft.tech` con una cuenta que tenga `users.is_admin = true` y abre la pestaña
**Admin**: resumen, solicitudes (aprobar/rechazar/CSV), clientes (plan, días, ilimitado, cortar, suspender,
hacer/quitar admin, contraseña, eliminar, crear), planes, actividad y sistema. Cada acción queda en `audit_log`.

El rol se da por consola, o desde la propia web con «Hacer admin»:

```bash
cd /opt/vpnmax/backend
sudo -u vpnmax .venv/bin/python -m app.admin admin correo@ejemplo.com   # --quitar para revertirlo
```

La API que usa la web es `/admin/api/*` con el token de acceso de esa cuenta (ver
[`docs/WEB_API_CONTRATO.md`](docs/WEB_API_CONTRATO.md)). El **panel HTML antiguo se retiró en W8**: las rutas
`/admin` y `/admin/...` que no son JSON redirigen (308) a la web.

Equivalente por consola:

```bash
cd /opt/vpnmax/backend
sudo -u vpnmax .venv/bin/python -m app.admin list
sudo -u vpnmax .venv/bin/python -m app.admin show    cliente@correo.com
sudo -u vpnmax .venv/bin/python -m app.admin grant   cliente@correo.com "1 GB"   # suma al plan activo
sudo -u vpnmax .venv/bin/python -m app.admin extend  cliente@correo.com 30
sudo -u vpnmax .venv/bin/python -m app.admin unlimited cliente@correo.com [--quitar]
sudo -u vpnmax .venv/bin/python -m app.admin cut     cliente@correo.com
```

## Estructura

```
app/                          cliente Android (Compose, Material 3)
├─ core/crypto/               TokenStore (EncryptedSharedPreferences + Keystore)
├─ core/network/              ApiClient (OkHttp + CertificatePinner), TlsPinning
├─ core/vpn/                  VpnProtocol/VpnEngine/VpnEngines (modos), AwgEngine (motor AmneziaWG y WireGuard)
└─ ui/                        tema "aurora nocturna", componentes propios, login y estado
backend/                      API FastAPI
├─ app/routers/               auth · account · connection
├─ app/subscriptions.py       reglas de acumulación, corte e ilimitado
├─ app/ratelimit.py           límite de intentos de acceso
├─ app/awg.py                 claves Curve25519, IP fija y config AmneziaWG
├─ app/admin_api.py           API JSON del panel admin (la usa la web; rol users.is_admin)
└─ app/admin.py               CLI de administración
tunnel/                       módulo nativo oficial amneziawg-android (vendorizado, Apache-2.0)
gradle/libs.versions.toml     version catalog: una sola fuente de versiones
docs/                         PLAN_PROTOCOLOS.md (plan maestro multi-protocolo), PLAN.md, API.md, DECISIONES.md
.github/workflows/            build.yml (debug) y release.yml (APK firmado + asset)
```

## Cómo compilar

Requisitos: **JDK 21**, Android SDK 37 (AGP 9.4.0), Gradle 9.8.0 y **Go 1.25** la primera vez (compila el
núcleo del túnel con CMake+NDK).

```bash
./gradlew :app:assembleDebug        # APK de desarrollo
./gradlew :app:assembleRelease      # APK sin firmar (lo firma el CI)
```

En cada push a `main`, `release.yml` compila, firma con un keystore de CI, limita las ABIs a `arm64-v8a`
y publica el APK como asset de una release. Tamaño actual: **~5 MB**.

## Seguridad

- La contraseña del usuario **nunca** se guarda en el móvil: solo los tokens, en `EncryptedSharedPreferences`
  (AES-256-GCM con clave del Keystore). Contraseñas en servidor con **argon2id**.
- `usesCleartextTraffic=false`. La confianza TLS no se improvisa: `network_security_config.xml` solo acepta
  **nuestro certificado** (`res/raw/api_cert.pem`) además del almacén del sistema, y encima va un
  `CertificatePinner` con el SHA-256 de la clave pública del servidor.
- El rate limiting de registro extrae la IP real tras Cloudflare/Nginx (`CF-Connecting-IP` / `X-Forwarded-For`),
  `/auth/refresh` respeta el modo mantenimiento, y los comprobantes de pago se sirven con `X-Content-Type-Options: nosniff`.
- **Renovar el certificado exige** actualizar `res/raw/api_cert.pem` y `TlsPinning.API_SPKI_SHA256` y publicar
  la app.
- MariaDB escucha solo en loopback; los endpoints internos exigen token; panel con CSP, cookie httponly y
  límite de intentos. Sin secretos en el repo: `.env` vive solo en el servidor (600). El `admin.hash`
  del panel HTML ya no se usa desde W8 (se puede borrar).
- Pendiente de hardening (ver roadmap): `ufw`, 2FA en el panel, backups cifrados fuera del VPS.

## Roadmap

> Modos de conexión adicionales (WireGuard, OpenVPN, IKEv2…): ver [`docs/PLAN_PROTOCOLOS.md`](docs/PLAN_PROTOCOLOS.md),
> que es el documento maestro y lleva el registro de progreso.

1. **F2** — registro dentro de la app, consumo en vivo y estados de error finos.
2. **F3** — kill switch, reconexión automática y notificación persistente del túnel.
3. **F4** — pulido visual: animaciones de entrada, tipografía e iconografía propias *(icono adaptativo **Escudo Dúo** integrado en app y web)*.
4. **F5** — QA, firma de release definitiva, política de privacidad y Play listing (o APK directo).
5. **Producción** — `ufw`, 2FA, backups cifrados fuera del VPS y segundo VPS solo para la VPN.

## Licencia

Código propio. El módulo `tunnel/` proviene de
[amneziawg-android](https://github.com/amnezia-vpn/amneziawg-android) (Apache-2.0) y conserva sus avisos.
