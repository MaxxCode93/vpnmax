# VPN Max — Plan completo (para aprobación)

**App:** `VPN Max` · paquete `cu.maxwell.vpnmax` · Kotlin + Compose · Gradle 9.8.0 · version catalog
**Servidor:** VPS existente (`186.242.208.72`, Ubuntu 24.04, nginx + iRedMail + MariaDB + Docker)
**Estado actual:** WireGuard desplegado con wg-easy y un cliente probado. Este plan añade OpenVPN, backend propio y app.

---

## 0. Decisiones que necesitan tu aprobación

| # | Decisión | Opciones | Mi recomendación |
|---|---|---|---|
| D1 | Protocolo de la app | (a) OpenVPN, (b) WireGuard, (c) ambos | **(a) OpenVPN para v1**: es lo que pediste y permite usuario/contraseña real, sin repartir claves. WireGuard se queda para clientes "pro" o para ti. |
| D2 | Licencia del motor VPN Android | (a) ICS OpenVPN (GPLv2), (b) motor propio sobre `VpnService`, (c) WireGuard tunnel lib (Apache-2.0) | **(a) solo si la app es open source**. Si quieres app cerrada y de pago, GPLv2 te obliga a publicar el código: habría que ir a (c) o a un motor con licencia comercial. **Esto hay que decidirlo antes de escribir código**, no después. |
| D3 | Lenguaje del backend | (a) Python FastAPI, (b) Rust (axum), (c) Kotlin Ktor | **(a) FastAPI**: más rápido de entregar, ya trabajas Python, y el rendimiento sobra para cientos de usuarios. |
| D4 | Distribución | Google Play (25 USD única vez, política específica de apps VPN) o APK directo | **Play + APK directo** para Cuba, donde Play + pago es complicado. |
| D5 | Cobro | Stripe (no disponible desde Cuba), USDT/crypto, transferencia, efectivo | **Crypto + cobro manual** al inicio; Stripe cuando haya entidad/pasarela viable. |

---

## 1. Arquitectura

```
┌─────────────────┐   HTTPS + JWT    ┌──────────────────────┐        ┌─────────────┐
│  App Android     │ ───────────────▶ │  API VPN Max         │ ─────▶ │  MariaDB    │
│  VPN Max         │ ◀─────────────── │  FastAPI (Docker)    │        │  (local)    │
└────────┬────────┘  perfil .ovpn    └──────────┬───────────┘        └─────────────┘
         │                                       │ usuarios, planes, sesiones, uso
         │ OpenVPN (TCP 443 / UDP 1194)          │ auth-user-pass-verify + client-connect
         ▼                                       ▼
┌──────────────────────────────────────────────────────────────────┐
│  openvpn-server (contenedor)  +  nginx (TLS)  +  wg-easy (actual) │
└──────────────────────────────────────────────────────────────────┘
                          VPS 186.242.208.72
```

**Tres piezas nuevas en el VPS**

1. **`api.rhasoft.tech`** — backend HTTPS (FastAPI en Docker, detrás de tu nginx). Única puerta a la base de datos: **nunca se expone 3306 a Internet**.
2. **openvpn-server** — protocolo OpenVPN con `tls-crypt`, autenticación usuario/contraseña validada contra MariaDB (script `auth-user-pass-verify`), IP fija por usuario y contabilidad de tráfico.
3. **Panel de administración** — mínimo, dentro del propio backend: crear/renovar/suspender usuarios, ver consumo, ver sesiones activas.

**Por qué un backend y no la app contra MySQL:** una app Android que hable directo con MySQL obliga a abrir 3306 al mundo y a meter credenciales de la base en el móvil. Cualquiera con el APK tendría la base. El backend es obligatorio, no un adorno.

---

## 2. Modelo de datos (MariaDB)

```sql
users            id, email, password_hash (argon2id), status, created_at, last_login, role
plans            id, name, price_cents, currency, days, traffic_gb, max_devices, active
subscriptions    id, user_id, plan_id, starts_at, expires_at, status, auto_renew
devices          id, user_id, device_name, platform, public_key_or_cert_id, created_at, revoked_at
vpn_sessions     id, user_id, device_id, started_at, ended_at, bytes_in, bytes_out, remote_ip
usage_daily      user_id, day, bytes_in, bytes_out        -- agregado para cuotas
invoices         id, user_id, subscription_id, amount, method, reference, paid_at
audit_log        id, actor, action, target, payload_json, created_at
```

Aislamiento: base propia `vpnmax`, usuario MariaDB dedicado, solo `localhost`/socket Unix.

---

## 3. API (v1, lo mínimo que la app necesita)

| Método | Ruta | Uso |
|---|---|---|
| POST | `/auth/register` | alta de usuario, email verificado opcional |
| POST | `/auth/login` | devuelve `access` + `refresh` JWT |
| POST | `/auth/refresh` | rotación de token |
| POST | `/auth/logout` | revoca dispositivo |
| GET | `/me` | estado de cuenta, plan, vencimiento, consumo |
| GET | `/plans` | catálogo de planes |
| POST | `/subscribe` | crea/renueva suscripción (según método de cobro) |
| GET | `/connection/profile` | devuelve el `.ovpn` **personalizado** + credenciales VPN |
| POST | `/connection/revoke` | corta el acceso de un dispositivo |
| GET | `/usage` | consumo diario/mensual |
| POST | `/admin/*` | panel: alta, renovación, suspensión, métricas |

Reglas duras: JWT firmado (RS256 o HS256 con rotación), contraseñas **argon2id**, límite de intentos por IP y usuario, `429` en abuso, `403` si la suscripción está vencida, logs sin datos sensibles.

---

## 4. Servidor OpenVPN (lo técnico delicado)

- **Modo:** `tls-crypt` + `auth-user-pass-verify` contra MariaDB → usuario/contraseña reales, revocables en el acto.
- **Transporte:** **TCP 443** como principal (pasa DPI y firewalls hostiles; se disfraza de HTTPS) y **UDP 1194** como alternativa de velocidad. Puerto 443 ya está ocupado por nginx: openvpn-server escucha en 443 solo si le damos su propio puerto (p. ej. `443` interno con nginx en `8443`), o usamos **1194 TCP/UDP + 443 TCP en paralelo**. Decisión fina cuando lo montemos.
- **IP por usuario:** `client-connect` asigna IP estable desde MariaDB (auditoría y límites por IP).
- **Cuotas:** `client-disconnect`/lectura del fichero `status` → `usage_daily`; al superar el plan, se corta la sesión.
- **Certificados:** CA propia, un certificado por usuario emitido por el backend, servidor nunca expone la CA privada.
- **Cifrado:** AES-256-GCM, DH/ECDH moderno (`ecdh-curve prime256v1` o X25519 si la versión lo permite), `tls-crypt` con clave propia, sin compresión.
- **Anti-abuso:** `max-clients` por usuario, bloqueo de P2P si lo decides, límites de velocidad por plan (`tc`/`shaper`).

---

## 5. App Android — stack y estructura

**Base técnica**

- Gradle **9.8.0**, AGP 9.x (verificar matriz oficial AGP↔Gradle al iniciar), JDK 21, Kotlin 2.2.x, K2 compiler.
- `compileSdk 36` (Android 16), `targetSdk 36`, `minSdk 26`.
- **Version catalog** `gradle/libs.versions.toml` para todas las dependencias (nada de versiones sueltas en los módulos) + `buildSrc`/convention plugins si crece.
- Compose + Material 3, Navigation Compose, Hilt, Retrofit/OkHttp + kotlinx.serialization, Room (caché de consumo), DataStore, WorkManager (renovación de token, avisos), Coil.
- **Efectos propios**: `Modifier.blur` (API 31+), gradientes animados con `Animatable`, `Lottie` para la marca, haptics, edge-to-edge, dynamic color, tipografía propia. Todo con `@Preview` y sin librerías de UI "de plantilla": componentes propios en `core-ui`.

**Módulos**

```
app/            navegación, tema, arranque
core-ui/        componentes, efectos, tipografía, colores
core-network/   cliente HTTP, interceptor de auth, pinning TLS
core-crypto/    EncryptedSharedPreferences, Keystore, almacenamiento del token
core-vpn/       motor OpenVPN, servicio en primer plano, estados, reconexión
feature-auth/   login, registro, recuperación
feature-home/   estado del túnel, botón conectar, consumo, plan
feature-account/ cuenta, dispositivos, facturación
feature-admin/  (interno) solo si lo quieres en la app
```

**Persistencia de sesión:** el password **no se guarda nunca**. Solo `refresh`/`access` en `EncryptedSharedPreferences` (AES-256-GCM con clave del Keystore), y opción de re-login biométrico con `BiometricPrompt`.

---

## 6. Cifrado y seguridad (lo que pediste explícitamente)

| Capa | Medida |
|---|---|
| App ↔ API | TLS 1.3, certificado válido (`api.rhasoft.tech`), **certificate pinning** opcional, sin claves en el APK |
| Credenciales | argon2id en servidor · nunca en claro en el móvil · token en almacén cifrado por Keystore |
| Base de datos | solo local, usuario dedicado, contraseña fuerte, backups cifrados (`gpg`/`openssl`), sin 3306 público |
| Túnel | `tls-crypt`, AES-256-GCM, certificados por usuario, revocación inmediata |
| APK | R8 full mode, resource shrinking, sin logs de datos, `Play Integrity` opcional, ofuscación de nombres |
| Servidor | fail2ban, rate limit, 2FA en el panel admin, backups fuera del VPS, monitorización |
| Proceso | `.env` fuera del repo, secretos en el VPS con permisos `600`, auditoría de dependencias |

---

## 7. Fases, con criterio de aceptación

| Fase | Qué se entrega | Aceptado cuando |
|---|---|---|
| **F0** (1-2 días) | OpenVPN + auth contra MariaDB + 1 usuario de prueba | Conectas desde un cliente OpenVPN de escritorio y ves tráfico |
| **F1** (3-5 días) | Backend completo (auth, planes, perfil .ovpn, uso) + esquema BD + panel admin mínimo | Un usuario creado por API descarga su perfil y conecta |
| **F2** (1 semana) | App: login, registro, home, estado del túnel, consumo | Login real contra `api.rhasoft.tech` y datos correctos |
| **F3** (1 semana) | Motor VPN en la app: conectar/desconectar, reconexión, notificación, kill switch | Túnel funcional desde la app en un móvil real |
| **F4** (3-4 días) | Diseño final: efectos, animaciones, tema, tipografía | Capturas aprobadas por ti |
| **F5** (2-3 días) | QA, firma, Play listing, política de privacidad, APK | Instalable y estable en 2 dispositivos distintos |

**Estimación total realista:** 4-6 semanas de trabajo efectivo, con F0-F1 funcionando en la primera semana.

---

## 8. Riesgos (con nombre y apellidos)

1. **DPI / bloqueo del protocolo en Cuba.** OpenVPN UDP puro es bloqueable. Mitigación: TCP 443 + `tls-crypt`, y plan B con Xray/Hysteria si el ISP aprieta. Está en el diseño, no es un "ya veremos".
2. **Licencia GPLv2 del cliente Android** (D2). Si la app es de pago y cerrada, ICS OpenVPN no vale.
3. **Política de Google Play para VPN**: exige `VpnService`, prohibición de SDKs de anuncios, política de privacidad y declaración de datos. Hay que cumplirla o distribuir solo APK.
4. **Un solo VPS con web + correo + VPN**: si cae, cae todo; y un abuso de VPN puede quemar la IP y con ella tu correo. Recomendación firme: **segundo VPS solo para VPN** cuando haya clientes pagando.
5. **Legal**: reventa de conectividad regulada en Cuba (MINCOM/ETECSA). Y los términos del proveedor del VPS sobre reventa.
6. **Cobro**: sin Stripe desde Cuba; el ingreso depende de crypto o cobro manual. Impacta en `invoices` y en la renovación automática.

---

## 9. Estructura de repositorio propuesta

```
vpnmax/
├─ android/            app VPN Max (Gradle 9.8.0, libs.versions.toml)
├─ backend/            FastAPI + modelos + migraciones (Alembic)
├─ infra/              docker-compose, openvpn/, nginx/, scripts de backup
├─ docs/               este plan, decisiones, runbook de incidentes
└─ Makefile            make up / make test / make release
```

Repo privado en tu GitHub. Monorepo para que un solo `git clone` reproduzca el servicio.

---

## 10. Lo que necesito de ti para arrancar

1. **Aprobar o corregir D1-D5** (sobre todo D2: licencia).
2. **Registro DNS** `api.rhasoft.tech` → `186.242.208.72` (igual que el de `vpn`).
3. **Play Console** (25 USD) si vamos a publicar, y decírmelo para dejar el pipeline de firma listo.
4. **Acceso SSH de nuevo** (el de esta noche caducó) o pegar tú los comandos que te dé.
5. **Decidir si el segundo VPS entra ya** o cuando haya clientes.

---

## 11. Anexo: por qué no usar wg-easy para vender

wg-easy es perfecto para lo que tienes hoy: panel, clientes, límites de tráfico. Pero **no tiene usuarios, ni login, ni planes, ni facturación, ni API**: no puede alimentar una app. Se queda como herramienta de administración y para tus propios túneles; la venta va por el backend nuevo. No se tira nada de lo hecho.
