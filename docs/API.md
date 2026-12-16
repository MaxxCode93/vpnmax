# API VPN Max — v0.1

Base: `https://api.rhasoft.tech` · Autenticación: `Authorization: Bearer <access>`

| Método | Ruta | Cuerpo / respuesta |
|---|---|---|
| GET | `/health` | `{"status":"ok"}` |
| POST | `/auth/register` | `{email, password}` → `{access, refresh}` · 409 si el correo existe |
| POST | `/auth/login` | `{email, password}` → `{access, refresh}` · 401 credenciales, 403 suspendido |
| POST | `/auth/refresh` | token de refresco como Bearer → par nuevo |
| GET | `/me` | plan, vencimiento (UTC con `Z`), tráfico, `devices_used` y `pending_purchase` (solicitud en espera o `null`) · 403 si la cuenta está suspendida |
| GET | `/plans` | catálogo (solo planes visibles) |
| POST | `/purchases` | `{plan_id, contact?, note?}` → solicitud `pending` · 409 si ya hay una pendiente · 404 plan no disponible |
| GET | `/purchases` | mis últimas 20 solicitudes (`pending/approved/rejected/cancelled`) |
| DELETE | `/purchases/{id}` | cancelar mi solicitud pendiente |
| GET | `/connection/profile?device=android` | `.ovpn` del dispositivo |
| GET | `/connection/protocols` | modos de conexión disponibles: `[{"id","name"}]` (siempre `amneziawg`; `wireguard` y `ikev2` solo si el servidor los tiene listos) |
| GET | `/connection/amneziawg?device=android` | config AmneziaWG (claves e IP fija; crea el dispositivo la primera vez) |
| GET | `/connection/wireguard?device=android` | config WireGuard estándar del **mismo** dispositivo (mismas claves, subred `10.66.67.x`, sin ofuscación) · 503 si el modo no está listo |
| GET | `/connection/ikev2?device=android` | perfil IKEv2 del **mismo** dispositivo, en JSON: `server`, `identity`, `username`, `password` (EAP-MSCHAPv2) y `ca_pem`. 503 si el modo no está listo (`IKEV2_SERVER` + CA) |
| GET | `/connection/peers?proto=amneziawg\|wireguard\|ikev2` | interno (`X-Internal-Token`): peers de `awg0`/`wg0`, o credenciales EAP (`username`, `password`, `email`, `device`) para strongSwan |
| POST | `/connection/revoke?device=android` | corta ese dispositivo |

Contraseñas: **argon2id**. Tokens: JWT HS256 con `sub`, `typ`, `exp`. El password nunca se guarda en la app.


## Panel de administración (web, B4)

Base `https://api.rhasoft.tech/admin/api`, con `Authorization: Bearer <access>` de una cuenta con
`users.is_admin = true` (si no, 403; sin token, 401). `GET /me` devuelve `is_admin`.
Tabla completa de rutas y esquemas en [`WEB_API_CONTRATO.md`](WEB_API_CONTRATO.md#api-admin-b4-adminapi).

- Resumen, solicitudes (aprobar/rechazar/CSV), clientes (plan, días, ilimitado, cortar, suspender, admin,
  contraseña, eliminar, crear), planes (alta/edición/visible-oculto), auditoría y estado del sistema.
- El panel HTML antiguo se retiró en W8: `/admin` (y cualquier `/admin/...` que no sea JSON) redirige a la web.

## Compra de planes (manual)
1. La app muestra `/plans` a quien no tiene plan activo; el usuario elige uno → `POST /purchases`.
2. El admin ve la solicitud en `/admin/solicitudes` (badge en vivo, y correo si `ADMIN_NOTIFY_EMAIL` está definido).
3. Confirma el pago por correo y pulsa **Aprobar**: se aplica `grant` (suma GB y días si ya hay plan) y se avisa al usuario por correo.
4. `/me` deja de traer `pending_purchase` y trae el plan activo.
