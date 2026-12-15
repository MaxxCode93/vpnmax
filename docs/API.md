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
| POST | `/connection/revoke?device=android` | corta ese dispositivo |

Contraseñas: **argon2id**. Tokens: JWT HS256 con `sub`, `typ`, `exp`. El password nunca se guarda en la app.


## Compra de planes (manual)
1. La app muestra `/plans` a quien no tiene plan activo; el usuario elige uno → `POST /purchases`.
2. El admin ve la solicitud en `/admin/solicitudes` (badge en vivo, y correo si `ADMIN_NOTIFY_EMAIL` está definido).
3. Confirma el pago por correo y pulsa **Aprobar**: se aplica `grant` (suma GB y días si ya hay plan) y se avisa al usuario por correo.
4. `/me` deja de traer `pending_purchase` y trae el plan activo.
