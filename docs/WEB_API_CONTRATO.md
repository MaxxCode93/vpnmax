# Contrato de API que consume la web

Base: `https://api.rhasoft.tech` (variable `VITE_API_URL`). Verificado contra el repo el 2026-12-15 (`auth.py`, `account.py`, `security.py`, `ratelimit.py`, `subscriptions.py`, `routers/connection.py`).
Regla: **antes de usar un endpoint, leer su router y completar esta tabla.**

## Endpoints

| Método y ruta | Auth | Estado |
|---|---|---|
| `GET /health` devuelve `{status: "ok"}` | No | **Verificado** (`main.py`), cableado en W0 |
| `POST /auth/register` y `/auth/login` (cuerpo `Credentials`) devuelven `TokenPair` | No | **Verificado**. Son los de la app; la web **no** los usa |
| `POST /auth/refresh` (Bearer = refresh token) devuelve `TokenPair` | Refresh | **Verificado**. Solo app |
| `POST /auth/web/register` (201), `/auth/web/login`, `/auth/web/refresh`, `/auth/web/logout` (204) | Origin + cookie | **Escritos en B2 (W1)**, aún no ejecutados. Ver abajo |
| `GET /me` devuelve `Me` | Bearer access | **Verificado** (`routers/account.py`); cableado en W1. Campos B3.1: `started_at`, `days_total`, `days_left`, `expired_plan`, `expired_at` |
| `GET /me/usage?days=30` devuelve `list[{day, bytes}]` (1–90 días UTC, rellena con ceros) | Bearer access | **B3.1** (2026-12-16); aún no cableado en la web |
| `GET /plans` devuelve `list[PlanOut]` (solo planes activos) | No | **Verificado** (`routers/account.py`); cableado en W3 |
| `GET /me/devices` devuelve `list[DeviceOut]` | Bearer access | **Escrito en B3 (W2)**, aún no ejecutado |
| `GET /connection/amneziawg?device=<nombre>` devuelve el `.conf` (texto) | Bearer access | **Verificado** (lectura de código); cableado en W4. Errores: 402 sin plan o sin cuota, 409 límite de dispositivos, 403 dispositivo revocado |
| `POST /connection/revoke?device=<nombre>` devuelve `{device, revoked: true}` | Bearer access | **Verificado**; cableado en W4. 404 si no existe |
| `GET /connection/protocols`, `GET /connection/wireguard?device=` | Bearer access | **Verificado** (lectura de código); cableado en W4. IKEv2 no se ofrece en la web |
| `GET /connection/profile?device=` (.ovpn) | Bearer access | Verificado; de la app OpenVPN. La web no lo usa |
| `POST /connection/authenticate`, `/usage`, `GET /connection/peers` | Servidor VPN / token interno | **No son para la web** |
| `POST /purchases` (`PurchaseIn`, 201), `GET /purchases` (últimas 20), `DELETE /purchases/{id}` | Bearer access | **Verificado** (`routers/purchases.py`), cableado en W3. Errores: 404 plan o solicitud no disponible, 403 cuenta suspendida, 409 ya hay una pendiente o ya fue resuelta |
| `admin_web.py` | — | **Retirado en W8.** Su lógica vive en `admin_api.py` (JSON). `/admin` redirige a la web |

## Esquemas verificados (`backend/app/schemas.py`) y su espejo en `web/src/lib/api/types.ts`

| Esquema | Campos |
|---|---|
| `Credentials` | `email`, `password` (8 a 128 caracteres) |
| `TokenPair` | `access`, `refresh` |
| `PlanOut` | `id`, `name`, `days`, `traffic_gb` (**0 = sin límite**), `max_devices`, `price_cup` |
| `PurchaseIn` | `plan_id`, `contact?` (120), `note?` (300) |
| `PurchaseOut` | `id`, `plan_id`, `plan`, `price_cup`, `status` (`pending` \| `approved` \| `rejected` \| `cancelled`), `created_at`, `resolved_at?`, `admin_note?` |
| `Me` | `id`, `email`, `plan?`, `expires_at?`, `traffic_gb?`, `used_gb?`, `remaining_gb?`, `unlimited`, `max_devices?`, `devices_used?`, `pending_purchase?`, `started_at?`, `days_total?`, `days_left?`, `expired_plan?`, `expired_at?` (B3.1) |

## Datos del modelo que importan a la web (`models.py`)

- `Subscription`: los GB y los días **se suman** al comprar otro plan. `unlimited` se da a mano desde el panel y
  quita cuota y vencimiento.
- `Device`: tiene clave y IP de AmneziaWG; `revoked_at` marca los revocados. Solo cuentan los activos.
- `PurchaseRequest`: copia el nombre y el precio del plan al pedirlo.
- `AuditLog`: `actor`, `action`, `target`, `detail`. La web admin debe seguir escribiéndolo.
- `User`: **no tiene rol**. Ver WD11.
- Las fechas se guardan como `datetime.utcnow()`. `account.py` ya les añade `Z` al responder (`/me`, `purchase_out`); aun así la web usa siempre `parseApiDate()` por si algún endpoint no lo hace.

## Cambios de backend previstos

| ID | Fase | Qué |
|---|---|---|
| B1 | W0 | CORS con `WEB_ORIGINS`, credenciales permitidas, métodos `GET POST PUT PATCH DELETE`, cabeceras `Authorization` y `Content-Type`. **Parche entregado** |
| B2 | W1 | **Entregado.** Ver sección siguiente |
| B3 | W2 | **Entregado.** `GET /me/devices`. La config AmneziaWG y la revocación ya existen en `/connection/*` |
| B4 | W7 | **Entregado y desplegado (2026-12-16).** `users.is_admin`, `is_admin` en `/me`, y `/admin/api/*` en JSON que reutiliza la lógica de `admin_web.py` y escribe `AuditLog`. Ver sección siguiente |

## Errores

FastAPI responde `{"detail": "texto"}` o, en validación, `{"detail": [{"msg": ...}]}`.
`request()` los convierte en `ApiError(status, detail)`. Un 429 se muestra como "Demasiados intentos".

## Sesión web (B2): `/auth/web/*`

Reutiliza `auth.register`, `auth.login` y `auth.refresh` (mismos límites de intentos y mensajes) y solo cambia la entrega:

| Ruta | Cuerpo | Respuesta | Notas |
|---|---|---|---|
| `POST /auth/web/register` | `Credentials` | 201 `{access, expires_in}` + `Set-Cookie` | 409 correo repetido; 429 límite de altas |
| `POST /auth/web/login` | `Credentials` | 200 `{access, expires_in}` + `Set-Cookie` | 401 credenciales; 403 cuenta suspendida; 429 bloqueo |
| `POST /auth/web/refresh` | (vacío; cookie) | 200 `{access, expires_in}` + `Set-Cookie` rotada | 401 sin cookie o token inválido; 403 cuenta suspendida |
| `POST /auth/web/logout` | (vacío) | 204 + cookie borrada | |

- Cookie `vpnmax_refresh`: `HttpOnly; Secure; SameSite=Lax` (configurable con `WEB_COOKIE_SAMESITE`), `Path=/auth/web`,
  `Max-Age = REFRESH_TOKEN_DAYS` días. Sin atributo `Domain` (solo `api.rhasoft.tech`).
- Todas las rutas exigen `Origin` ∈ `WEB_ORIGINS`; si no, 403 "Origen no permitido". Respuestas con `Cache-Control: no-store`.
- `expires_in` = `ACCESS_TOKEN_MINUTES * 60`. La web renueva 60 s antes.
- Los clientes de la web envían `credentials: 'include'` solo a estas rutas; el resto va con `Authorization: Bearer`.
- La app Android sigue usando `/auth/*`, sin cambios.

## Cómo leer `Me` (de `subscriptions.summary` y `account.py`)

| Campo | Significado |
|---|---|
| `plan` | Nombre del **último** plan comprado; `null` si no hay suscripción activa y sin vencer |
| `traffic_gb` | Cuota **acumulada** (los GB de planes sucesivos se suman); `null` si es ilimitado |
| `used_gb`, `remaining_gb` | Consumo y saldo en GB (3 decimales); `remaining_gb` es `null` si es ilimitado; nunca negativo |
| `expires_at` | Vencimiento acumulado, con `Z`; `null` si es ilimitado |
| `unlimited` | Lo activa el admin a mano: sin cuota ni vencimiento |
| `max_devices`, `devices_used` | Límite del plan y dispositivos activos (no revocados) |
| `pending_purchase` | Solicitud de compra en espera, si hay |

Sin suscripción activa, todos los campos de plan valen `null` y `unlimited` es `false`. Un plan **vencido** se ve igual
que "sin plan" (ver pregunta abierta 13 del maestro).

## `GET /me/devices` (B3)

Lista todos los dispositivos de la cuenta, el más reciente primero: `name`, `platform`, `wg_ip?`, `created_at`,
`revoked_at?` (con fecha = revocado, no cuenta contra el límite). Nunca incluye claves privadas ni públicas.

## API admin (B4): `/admin/api/*`

Escrito en `backend/app/admin_api.py` (router `admin-api`). Es el **único** panel desde W8: `admin_web.py` y
`admin_ui.py` se eliminaron y las rutas antiguas `/admin` redirigen (308) a la web.
Autenticación: `Authorization: Bearer <access>` de una cuenta con `users.is_admin = TRUE`.
Sin token → 401; con token de una cuenta normal → 403 «Solo para administradores».
Todas las acciones escriben `AuditLog` con el correo del admin como `actor`. Fechas siempre con `Z`.

| Método y ruta | Cuerpo | Respuesta |
|---|---|---|
| `GET /admin/api/overview` | — | `{stats:{pending,total_users,new_7d,with_plan,without_plan,expiring_soon,unlimited,suspended,active_devices,used_gb_active,rev_month_cup,rev_total_cup}, pending_preview[], expiring_soon_list[], top_consumers[], recent_logs[]}` |
| `GET /admin/api/purchases` | — | `{pending[], history[]}` (pendientes por antigüedad, historial 60 últimas; `user_has_active_plan` por fila) |
| `GET /admin/api/purchases/export.csv` | — | CSV (`text/csv`) con las mismas columnas que el panel |
| `POST /admin/api/purchases/{id}/approve` | `{mode: "sumar"\|"nuevo"}` | `{ok, mail_sent}` · 404/409 si no existe o ya se resolvió |
| `POST /admin/api/purchases/{id}/reject` | `{reason}` | `{ok}` |
| `GET /admin/api/users?f=&q=&p=` | — | `{total, page, pages, items[]}` · `f` = `todos\|plan\|sinplan\|vence\|suspendidos`; 40 por página |
| `POST /admin/api/users` | `{email, password, is_admin}` | 201 `{id, email, is_admin}` · 409 correo repetido |
| `POST /admin/api/users/{id}/grant` | `{plan_id, mode}` | `{ok, plan, traffic_gb, expires_at, unlimited}` |
| `POST /admin/api/users/{id}/extend` | `{days}` (1–365) | `{ok, days, expires_at}` |
| `POST /admin/api/users/{id}/unlimited` | — | `{ok, unlimited}` (alterna) |
| `POST /admin/api/users/{id}/cut` | — | `{ok}` |
| `POST /admin/api/users/{id}/suspend` | — | `{ok, is_active}` · 400 sobre la propia cuenta |
| `POST /admin/api/users/{id}/admin` | — | `{ok, is_admin}` · 400 sobre la propia cuenta o si es el último admin |
| `POST /admin/api/users/{id}/password` | `{password}` (8+) | `{ok}` |
| `DELETE /admin/api/users/{id}` | `{confirm: "BORRAR"}` | `{ok}` · borra también dispositivos, suscripciones, solicitudes y consumo diario |
| `POST /admin/api/devices/{id}/revoke` | — | `{ok}` · 404 si no existe |
| `GET /admin/api/plans` | — | `[{id,name,days,traffic_gb,max_devices,price_cup,is_active,sales_count}]` (incluye ocultos) |
| `POST /admin/api/plans` | `PlanWriteIn` | 201 `{id, name}` |
| `PUT /admin/api/plans/{id}` | `PlanWriteIn` | `{ok}` |
| `GET /admin/api/audit` | — | últimas 200 filas de `audit_log` |
| `GET /admin/api/system` | — | `{mail_enabled, smtp_port, smtp_security, mail_from, admin_notify_email, support_email, server_utc, protocols:{amneziawg,wireguard,ikev2}}` |
| `POST /admin/api/system/testmail` | `{to}` | `{ok, to}` · 400 si falta `SMTP_HOST` |

Cómo se marca un admin: por consola, `python -m app.admin admin correo@ejemplo.com` (y `--quitar` para revertir),
o desde la propia web con «Hacer admin». Las cuentas creadas antes de B4 quedan con `is_admin = FALSE`.
