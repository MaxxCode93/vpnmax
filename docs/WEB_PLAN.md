# Plan por fases de la web

Aprobado el 2026-12-15. Cada fase termina con: web compilando en CI, `WEB_MAESTRO.md` actualizado y un zip.

| Fase | Entrega | Cambios de backend | Se acepta cuando |
|---|---|---|---|
| **W0 Fundamentos** | Scaffold, tokens, cliente de API, layout, CI, MD maestro | B1: CORS | CI en verde; `/` muestra "Servicio en línea" |
| **W1 Auth** | Entrar, registrarse, cerrar sesión, refresh por cookie, rutas protegidas | B2: `/auth/web/login`, `/register`, `/refresh`, `/logout` con cookie `httpOnly` | Entras con cuenta real y la sesión sobrevive a recargar |
| **W2 Panel cliente** | Resumen: plan, vencimiento, GB usados y restantes, ilimitado, dispositivos, compra pendiente | B3 si falta listar dispositivos o historial de consumo | Los datos coinciden con `/me` y con la app |
| **W3 Planes y compra** | Catálogo, solicitar compra, estado pendiente, historial, cancelar | Ninguno previsto | Flujo completo hasta que el admin aprueba |
| **W4 Conexión y descargas** | Descarga de la APK (última release), configuración AmneziaWG con QR, revocar dispositivo, guía | B3 si falta algo | Un usuario nuevo se conecta usando solo la web |
| **W5 Landing pública** | Portada, planes, FAQ, descarga, privacidad y términos | Ninguno | Lighthouse ≥ 90 y responsive en móvil |
| **W6 Hardening y despliegue** | CSP y cabeceras, límite de intentos, nginx de `vpnmax.rhasoft.tech`, e2e con Playwright, runbook | Límite de intentos si falta | Desplegada en el VPS y e2e en verde |
| **W7 Módulo admin** | Dentro de la web: usuarios, solicitudes de compra, planes, auditoría; visible solo a admins | B4: rol admin (WD11), `is_admin` en `/me`, API JSON `/admin/api/*` con la misma lógica que `admin_web.py` | Un admin hace desde la web todo lo que hoy hace en el panel |
> **W7 entregada y desplegada el 2026-12-16**: B4 en producción (`users.is_admin`, `is_admin` en `/me`, `/admin/api/*`),
> admin marcado `carlosmaxwell93@gmail.com`, build nuevo compilado y subido a `/var/www/vpnmax`.
> **W8 entregada el 2026-12-16**: el panel HTML viejo ya no existe; `/admin` redirige a la web.

| **W8 Retirar el panel viejo** ✅ | Retirado `admin_web.py`/`admin_ui.py`; `/admin` y `/admin/...` redirigen (308) a la web; `ADMIN_USERNAME`/`ADMIN_PASSWORD_HASH`/`ADMIN_PASSWORD_FILE` fuera de `config.py`; pruebas migradas al API JSON | Retirar rutas HTML | **Cumplido 2026-12-16**: 51 tests en verde y desplegado en el VPS |

## Criterios transversales (cada fase)

- Responsive hasta 360 px, foco visible con teclado, `prefers-reduced-motion` respetado.
- Estados de carga, vacío y error en toda pantalla con datos.
- Sin tokens en el almacenamiento del navegador.
- Textos en español, sin jerga técnica de servidor.

## Riesgos

- Navegador y certificado de la API (pregunta abierta 1 del maestro).
- W7 toca la parte más sensible (administración): se entrega con auditoría (`AuditLog` ya existe) y pruebas.
- Sin compilar en el sandbox, cada fase puede traer errores de build: se corrigen como `Wn.1` antes de seguir.
