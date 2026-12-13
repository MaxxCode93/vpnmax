# API VPN Max — v0.1

Base: `https://api.rhasoft.tech` · Autenticación: `Authorization: Bearer <access>`

| Método | Ruta | Cuerpo / respuesta |
|---|---|---|
| GET | `/health` | `{"status":"ok"}` |
| POST | `/auth/register` | `{email, password}` → `{access, refresh}` · 409 si el correo existe |
| POST | `/auth/login` | `{email, password}` → `{access, refresh}` · 401 credenciales, 403 suspendido |
| POST | `/auth/refresh` | token de refresco como Bearer → par nuevo |
| GET | `/me` | plan, vencimiento, tráfico y dispositivos |
| GET | `/plans` | catálogo |
| GET | `/connection/profile?device=android` | `.ovpn` del dispositivo |
| POST | `/connection/revoke?device=android` | corta ese dispositivo |

Contraseñas: **argon2id**. Tokens: JWT HS256 con `sub`, `typ`, `exp`. El password nunca se guarda en la app.
