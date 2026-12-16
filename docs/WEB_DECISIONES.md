# Decisiones de la web VPN Max

Complementa `docs/DECISIONES.md` (decisiones de la app). Identificadores `WD#`.

| # | Decisión | Estado | Fecha | Nota |
|---|---|---|---|---|
| WD1 | Stack: Vite + React + TypeScript | Aprobado | 2026-12-15 | Next.js descartado: no hay necesidad de SEO pesado ni de un proceso Node en el VPS |
| WD2 | Dominios: web en `vpnmax.rhasoft.tech`, API en `api.rhasoft.tech` | Aprobado | 2026-12-15 | Orígenes distintos, mismo sitio (`rhasoft.tech`): hace falta CORS con credenciales; las cookies `SameSite=Lax` viajan entre ambos |
| WD3 | Sesión: access token en memoria, refresh en cookie `httpOnly` emitida por la API | Aprobado en principio | 2026-12-15 | Endpoints `/auth/web/*` nuevos; no cambian los de la app. Detalle en W1 |
| WD4 | El panel admin pasa a ser un módulo de la web, visible solo a usuarios admin | **Cumplido** | 2026-12-16 | W7 en producción; W8 retiró el panel HTML (`admin_web.py`) y `/admin` redirige a la web |
| WD5 | La IA no compila en su sandbox. Compila GitHub (CI) y la persona en local | Aprobado | 2026-12-15 | Cada zip lleva el código fuente completo de la fase y el workflow; la compilación `dist` sale como artefacto del CI |
| WD6 | Monorepo: la web vive en `web/` dentro de `vpnmax` | Propuesto, adoptado en W0 | 2026-12-15 | Reabrir si se prefiere repo aparte |
| WD7 | Tipografías autoalojadas (Fontsource), sin CDNs | Adoptado en W0 | 2026-12-15 | Privacidad (es un servicio VPN) y CSP estricta en W6 |
| WD8 | Datos del servidor con TanStack Query; rutas con React Router 7 declarativo | Adoptado en W0 | 2026-12-15 | |
| WD9 | Estilos con Tailwind 4; tokens copiados de `Theme.kt` | Adoptado en W0 | 2026-12-15 | La app es la fuente de verdad del color |
| WD10 | La web no cobra: solo crea solicitudes de compra | Adoptado | 2026-12-15 | Sigue D5 de la app (cobro pendiente) |
| WD11 | Cómo se define un admin (columna `is_admin` en `users` frente a tabla de roles) | **Adoptada**: columna booleana `users.is_admin`, expuesta en `/me` | 2026-12-16 | Tabla de roles descartada por ahora. `python -m app.admin admin correo` da el rol; la web lo muestra y lo cambia |
| WD12 | Recuperación de contraseña por correo | **Aplazada a W6** (no entra en W1) | 2026-12-15 | Requiere tabla de tokens y plantilla de correo (hay SMTP en `config.py`). La persona puede adelantarla cuando quiera |
| WD13 | Idiomas: solo español | Adoptado | 2026-12-15 | Sin i18n por ahora; los textos viven en los componentes |
| WD14 | En `localStorage` solo hay una marca `vpnmax.session=1` ("hubo sesión"), nunca un token | Adoptado en W1 | 2026-12-15 | Evita llamar a `/auth/web/refresh` (y ver un 401) en cada visita anónima. No es un secreto |
| WD15 | La sesión web reutiliza la lógica de `/auth/*` (incluidos límites de intentos) y se protege con comprobación de `Origin` | Adoptado en W1 | 2026-12-15 | Sin duplicar reglas ni tocar la app. `SameSite=Lax` más `Origin` frente a CSRF |
| WD16 | Tras un 401 el cliente renueva la sesión y reintenta **una** vez; las renovaciones simultáneas comparten una petición | Adoptado en W1 | 2026-12-15 | |
| WD17 | En W2 los dispositivos son de solo lectura; revocar y descargar la configuración llegan en W4 | Adoptado | 2026-12-15 | Sigue `WEB_PLAN.md`. Los endpoints ya existen en `/connection/*` |
| WD18 | Umbrales de estado: "vence pronto" con 3 días o menos; barra ámbar al 85 % de la cuota y coral al 100 % | Adoptado en W2 | 2026-12-15 | Constantes en `accountState.ts`; cambiar ahí si se prefiere otro margen |
| WD19 | Sin historial de consumo por día | Adoptado | 2026-12-15 | El backend solo guarda el total. Ver pregunta abierta 14 |
