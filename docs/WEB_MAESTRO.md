# MAESTRO: Web VPN Max

Documento vivo. **Cualquier IA o persona que retome el trabajo empieza aquí.**
Última actualización: 2026-12-15, al cerrar W2.

## 0. Cómo retomar (leer en este orden)

1. Este archivo completo, sobre todo las secciones 5 (estado) y 6 (siguiente paso).
2. `docs/WEB_DECISIONES.md`: lo ya decidido. No se reabre sin que la persona lo pida.
3. `docs/WEB_API_CONTRATO.md`: qué API consume la web y qué falta en el backend.
4. `docs/WEB_PLAN.md`: fases con criterios de aceptación.
5. `docs/WEB_DISENO.md`: identidad visual y reglas de UI.

Antes de escribir código, abrir el repo `MaxxCode93/vpnmax` y confirmar que lo descrito aquí sigue siendo cierto.

## 1. Objetivo

Web contraparte de la app Android VPN Max, en `https://vpnmax.rhasoft.tech`, que habla con la API en
`https://api.rhasoft.tech`. Cubre: cuenta, plan y consumo, compra, conexión y descargas, landing pública,
y al final el panel de administración como módulo de la misma web (solo para usuarios admin).

## 2. Reglas de trabajo

- Se trabaja por fases (`WEB_PLAN.md`). Al terminar cada una: actualizar este MD y entregar un zip.
- **No se compila en el sandbox de la IA** (decisión WD5). Todo código se entrega sin verificar por compilador;
  lo verifica el CI de GitHub (`.github/workflows/web.yml`) y la persona en local. Hay que decirlo en la bitácora.
- Idioma de la interfaz, commits y documentación: español. Código y nombres técnicos: inglés cuando sea lo habitual.
- El zip refleja la **estructura del repo**: se descomprime en la raíz y queda `web/`, `docs/`, `.github/`, `parches/`.
- Cada zip es un **snapshot completo y acumulado** de lo que la web tiene hasta esa fase (`web/` entero).
- No se toca `app/` ni `backend/` directamente: los cambios al backend van como parche en `parches/` y se
  registran en la sección 7. Todo parche se prueba con `git apply --check` contra copias fieles de los archivos.
- No se inventan endpoints. Antes de usar uno, leer su router en `backend/app/routers/` y anotarlo en
  `WEB_API_CONTRATO.md`.
- Nada de tokens en `localStorage`/`sessionStorage` (WD3).
- Sin CDNs externos: tipografías autoalojadas (WD7).

## 3. Mapa del repo

```
vpnmax/
  app/                 Android (Compose). Tema: app/src/main/java/cu/maxwell/vpnmax/ui/theme/Theme.kt
  backend/app/         FastAPI: main.py, config.py, models.py, schemas.py, routers/, admin_web.py
  docs/                PLAN.md, API.md, DECISIONES.md de la app + los WEB_*.md de esta web
  web/                 ESTA WEB (Vite + React + TS)
  parches/             Parches de backend que acompañan a cada fase
  .github/workflows/   web.yml compila la web
```

Estructura de `web/src/`: `components/ui` (piezas), `components/layout` (AppShell), `features/<área>`
(hooks y lógica por área), `lib/` (api, format, env), `pages/` (rutas). Alias `@` = `src/`.

## 4. Stack

Los rangos están en `web/package.json`; las versiones exactas las fija `package-lock.json` (aún no existe: se
genera con el primer `npm install` y se commitea).

| Pieza | Elección |
|---|---|
| Build | Vite 7, Node 22 |
| UI | React 19, TypeScript estricto |
| Estilos | Tailwind 4 con tokens en `@theme` (`src/index.css`) |
| Rutas | React Router 7 (`BrowserRouter`, modo declarativo) |
| Datos del servidor | TanStack Query 5 |
| Tipografías | Schibsted Grotesk (interfaz) y Martian Mono (cifras), vía Fontsource |
| Tests | Vitest (lógica pura); Playwright llega en W6 |
| CI | GitHub Actions: typecheck, lint, test, build, artefacto `vpnmax-web-dist-<sha>` |

## 5. Estado por fase

| Fase | Estado | Notas |
|---|---|---|
| W0 Fundamentos | Verificada (2026-12-16) | `npm install` + lockfile commiteado; typecheck, lint, tests y build en verde |
| W1 Auth | Verificada (2026-12-16) | B1 y B2 aplicados en `main` y en el VPS; flujo registro→sesión→recarga probado en Chromium contra `localhost:5173` y contra `https://vpnmax.rhasoft.tech` |
| W2 Panel cliente | Verificada (2026-12-16); desplegada en `vpnmax.rhasoft.tech` | B3 aplicado; 31 tests; `/cuenta` comprobada contra la API real (cuenta nueva). Ver B3.1 |
| W3 Planes y compra | Pendiente | |
| W4 Conexión y descargas | Pendiente | |
| W5 Landing pública | Pendiente | |
| W6 Hardening y despliegue | Pendiente | |
| W7 Módulo admin | Pendiente | Aprobado: el panel admin pasa a ser parte de la web |
| W8 Retirar panel viejo | Pendiente | |

Leyenda: Pendiente, En curso, Entregada (sin verificar), Verificada (CI verde y probada por la persona).

### Qué contiene W0

- Proyecto Vite + React + TS configurado (`web/`), ESLint 9 plano, Vitest.
- Tokens de color, radios y tipografía copiados de `Theme.kt` ("tinta y señal").
- Cliente de API (`lib/api/client.ts`): errores tipados, Bearer opcional, cookies solo bajo demanda.
- Tipos espejo de `schemas.py` (`lib/api/types.ts`). Solo `GET /health` está cableado.
- Componentes: `Button`, `Panel`, `StatusDot`, `Wordmark`, `AppShell`.
- Páginas: `Home` (marcador con estado del servicio en vivo), `NotFound`, `/diseno` (solo en desarrollo).
- Utilidades con tests: formato de GB, CUP, fechas UTC, días restantes, porcentaje de uso.
- Workflow `web.yml` y parche de backend `parches/W0-backend-cors.patch`.

### Qué contiene W1

- **Backend (B2):** `backend/app/routers/web_auth.py` con `POST /auth/web/register|login|refresh|logout`.
  Reutiliza la lógica y los límites de intentos de `/auth/*` (sin tocar la app). El refresh token va en la cookie
  `vpnmax_refresh` (`HttpOnly; Secure; SameSite=Lax; Path=/auth/web`) y el JSON solo trae `{access, expires_in}`.
  Las cuatro rutas exigen que la cabecera `Origin` esté en `WEB_ORIGINS` (defensa CSRF).
- **Sesión en el navegador** (`features/auth/session.ts`): access token solo en memoria, renovación un minuto antes de
  caducar, refresh compartido entre llamadas simultáneas, reintento único tras un 401, sincronía entre pestañas.
  En `localStorage` solo hay una marca `vpnmax.session=1` ("hubo sesión"), no un token (WD14).
- **Pantallas:** `/entrar`, `/registro`, `/cuenta` (protegida; marcador que muestra correo y plan y cierra sesión).
- **Piezas:** `Field`, `AuthForm`, `RequireAuth`, `AuthProvider`; cabecera con "Entrar" o "Mi cuenta".
- **Cliente de API:** `/me` cableado (verificado en `routers/account.py`), `authApi`, `setAuthRefresher`.
- **Tests:** `client.test.ts` (8 casos), `validation.test.ts`, además de `format.test.ts` de W0.
- **Desarrollo:** proxy opcional de Vite (`VITE_API_URL=/api`) para que la cookie sea del mismo origen en localhost.

### Qué contiene W2

- **Backend (B3):** `GET /me/devices` (`routers/devices.py`, parche `W2-backend-devices.patch`). Devuelve nombre,
  plataforma, IP del túnel y fechas de cada dispositivo, activos y revocados. **No expone claves.**
- **Pantalla `/cuenta`:** plan, estado, GB disponibles (cifra grande en mono), barra de consumo, vencimiento y días,
  compra pendiente, dispositivos con contador `activos de máximo` y los revocados en un desplegable.
- **Estados** (`features/account/accountState.ts`, lógica pura con tests): sin plan, ilimitado, sin saldo (coral),
  vence pronto (ámbar, 3 días o menos), activo (lima). La barra pasa a ámbar al 85 % y a coral al 100 %.
- **Piezas:** `PlanSummary`, `UsageGauge` (`role="meter"`), `PendingPurchase`, `DevicesSection`.
- **Refresco:** `/me` y `/devices` se vuelven a pedir al volver a la pestaña (la cuota se actualiza al desconectar la VPN).
- **Tests nuevos:** `accountState.test.ts`; `formatGbValue` en `format.test.ts`.
- **Sin cambios de backend para el resto:** `/me` ya trae plan, cuota, vencimiento, límite de dispositivos y compra pendiente.

## 6. Siguiente paso exacto

**Cerrar W2 (lo hace la persona):**

1. Descomprimir `vpnmax-web-W2.zip` en la raíz del repo (acumulativo: incluye W0 y W1).
2. Backend: aplicar el parche nuevo (los de W0 y W1 ya los tienes): `git apply parches/W2-backend-devices.patch`
   y reiniciar el servicio. Comprobar: `curl -s https://api.rhasoft.tech/me/devices -H "Authorization: Bearer <access>"`
   debe devolver una lista JSON.
3. Web: `cd web && npm install && npm run typecheck && npm run lint && npm test && npm run build`.
   (Si aún no lo hiciste: commitear `package-lock.json` y activar `cache: npm` en `web.yml`.)
4. En el navegador, con una cuenta real, comprobar que `/cuenta` **coincide con la app**: plan, GB disponibles y usados,
   fecha de vencimiento y número de dispositivos. Probar además con: una cuenta sin plan, una ilimitada y, si se puede,
   una con compra pendiente.
5. Si algo falla, pegar el error a la IA: se corrige como **W2.1** antes de empezar W3.

**Después, W3 (planes y compra):** leer `backend/app/routers/purchases.py` y `backend/app/purchases.py`; cablear
`GET /plans` y los endpoints de compra (crear, listar historial, cancelar); pantalla `/planes` con catálogo, solicitud,
estado pendiente e historial. Recordar la regla de suscripciones: al comprar otro plan **se suman** GB y días.

## 7. Cambios al backend

| ID | Fase | Archivos | Estado |
|---|---|---|---|
| B1 | W0 | `main.py`, `config.py`, `.env.example`: CORS con `WEB_ORIGINS` | **Aplicado** en `main` y en el VPS (2026-12-16) |
| B2 | W1 | Nuevo `routers/web_auth.py`; `main.py` (include del router); `config.py` y `.env.example` (`WEB_COOKIE_SAMESITE`) | **Aplicado** en `main` y en el VPS (2026-12-16); probado con TestClient y en navegador |
| B3 | W2 | Nuevo `routers/devices.py` (`GET /me/devices`); `main.py` (include) | **Aplicado** en `main` y en el VPS (2026-12-16) |
| B3.1 | W2 | `models.py` (`UsageDaily`), `schemas.py` (`Me`+`UsageDayOut`), `routers/account.py` (`/me`, `/me/usage`), `routers/connection.py` (histórico diario y reuso de revocado), `tests/test_me_ciclo_historial.py` | **Aplicado** (2026-12-16). Ver sección 7.1 |

Planeados: B4 rol admin y API JSON de administración (W7), y los que haga falta en W3/W4 (revocar dispositivo y descargar la configuración ya existen en `/connection/*`). Detalle en `WEB_API_CONTRATO.md`.
API JSON de administración (W7). Detalle en `WEB_API_CONTRATO.md`.

### 7.1 Cambios B3.1 (2026-12-16) — respuestas a las preguntas abiertas 13, 14, 15 y 16

- **13 Plan vencido ≠ sin plan.** `GET /me` añade `expired_plan` y `expired_at` (solo cuando NO hay plan activo; `Z` al final). La web muestra estado **Plan vencido** ("Tu plan venció …").
- **14 Historial de consumo.** Tabla nueva `usage_daily (user_id, day, bytes)` con único por usuario y día UTC; la alimenta `POST /connection/usage`. Endpoint `GET /me/usage?days=30` (1–90) que devuelve la serie **rellena con ceros**: `[{day: "YYYY-MM-DD", bytes: n}]`. La app no lo usa.
- **15 Dispositivo revocado reutilizable.** Pedir config con el nombre de un dispositivo revocado ya no da 403: se le dan **claves nuevas** (la config del móvil perdido deja de valer), vuelve a contar en `max_devices` y puede dar 409 si el plan está lleno.
- **16 Ciclo y acumulación.** `GET /me` añade `started_at`, `days_total` y `days_left` (solo con plan con cuota y vencimiento). `plan` sigue siendo el **último** plan comprado; GB y días son el acumulado desde `started_at`. La web muestra "Ciclo iniciado el … · N días comprados en total".
- **Naves**: la app Android ignora los campos nuevos (JSON selectivo en Kotlin). No cambia ningún endpoint existente.

## 8. Convenciones de código

- Componentes: función exportada con nombre, un archivo por componente, props tipadas con `interface`.
- Nada de `any`. Los errores de red son `ApiError` (`status` 0 = sin conexión).
- Fechas de la API: siempre `parseApiDate()`; vienen en UTC y pueden faltar la `Z`.
- Dinero: enteros en CUP, formateados con `formatCup()`. Tráfico: `formatGb()`.
- Un acento por pantalla: el lima (`signal`) solo significa "protegido / bien". No se usa de adorno.
- Textos de interfaz: frases en minúscula salvo la inicial, verbos claros, errores que dicen qué hacer.
- Estado del servidor en TanStack Query; estado de UI en `useState`. Sin librería de estado global.

## 9. Bitácora

| Fecha | Quién | Qué |
|---|---|---|
| 2026-12-15 | Claude | Revisión del repo (README, PLAN, API, DECISIONES, main.py, config.py, models.py, schemas.py, Theme.kt). Plan aprobado. W0 escrita: scaffold, tokens, cliente de API, componentes, CI, parche CORS. Comprobado en sandbox solo: sintaxis TS sin errores (`tsc`), lógica de `format.ts` con aserciones equivalentes a su test, y `git apply --check` del parche contra copias fieles. **No se instaló ni compiló nada.** |
| 2026-12-15 | Claude | W1. Leídos `auth.py`, `security.py`, `ratelimit.py`, `account.py`. Escrito B2 (`web_auth.py`), sesión, formularios y rutas protegidas. Comprobado en sandbox: sintaxis TS sin errores, `validation.ts`, 8 escenarios de `client.ts` y 7 de `session.ts` con fetch y localStorage simulados, sintaxis Python de B2 y `git apply --check` sobre archivos fieles. **No se ejecutó el backend** (sin FastAPI en el sandbox) **ni se compiló/lintó la web** (sin dependencias). |
| 2026-12-16 | Okou | Aplicados B1–B3 en `main` y VPS; `web/` + `package-lock.json` + `web.yml` commiteados; web compilada en sandbox (typecheck/lint/31 tests/build OK) y desplegada en `https://vpnmax.rhasoft.tech` (SPA fallback); e2e en Chromium contra API real (registro→`/cuenta`→recarga). Añadido B3.1 (sección 7.1) con tests (28 en backend). |
| 2026-12-15 | Claude | W2. Leídos `subscriptions.py` y `routers/connection.py`. Escrito B3 (`GET /me/devices`) y el panel de cuenta. Comprobado en sandbox: sintaxis TS sin errores, lógica de `accountState`, render real (react-dom/server) de `PlanSummary` y `PendingPurchase` en 4 estados, sintaxis Python de B3 y `git apply --check` sobre archivos fieles. **No se ejecutó el backend ni se compiló/lintó la web**; `DevicesSection` y `Account` no se renderizaron (dependen de react-query y router, no instalados en el sandbox). |

## 10. Problemas conocidos y preguntas abiertas

1. **Certificado de la API.** Confirmar que `https://api.rhasoft.tech/health` abre en el navegador con un
   certificado de una CA pública y en el puerto esperado. La app puede usar un certificado propio o puerto distinto;
   el navegador no lo aceptaría. Si la URL lleva puerto, ponerlo en `VITE_API_URL`.
2. **Rol admin inexistente.** `User` no tiene rol y el admin actual es un usuario aparte (`admin_username` +
   hash en archivo). Para W7 hay que decidir cómo se convierte un usuario en admin (ver WD11).
3. **Panel admin actual** (`backend/app/admin_web.py`, HTML renderizado en servidor, ~36 KB): sin leer a fondo.
   Se analiza al empezar W7 y se mantiene en pie hasta lograr paridad (W8).
4. **Documentación de la app desfasada.** `docs/API.md` aún habla de OpenVPN y el README de AmneziaWG;
   `schemas.py` dice "OpenVPN". `routers/connection.py` y `routers/purchases.py` no se han leído: hacerlo en W4 y W3. Ya leídos: `auth.py`, `account.py`, `security.py`, `ratelimit.py`.
5. **Identidad visual.** El README del repo dice "aurora nocturna"; el código de la app (`Theme.kt`) dice
   "tinta y señal". La web sigue el código.
6. **Cobro (D5 de la app) sigue pendiente.** La web solo crea solicitudes de compra; el admin aprueba a mano.
7. **Recuperar contraseña** no existe en la API. Hay SMTP en `config.py`; decidir si entra en W1 o W6.
8. **Versiones de dependencias** sin fijar hasta el primer `npm install`. Si algún rango no resuelve, ajustarlo.
9. **Cookies en desarrollo.** Desde `http://localhost:5173` hacia `api.rhasoft.tech` el navegador trata la cookie como
   de otro sitio y `SameSite=Lax` no la envía. Opciones: usar el proxy de Vite (`VITE_API_URL=/api`, y
   `http://localhost:5173` en `WEB_ORIGINS`), probar contra un backend local, o probar ya desplegada.
   Evitar `WEB_COOKIE_SAMESITE=none` en producción.
10. **Cerrar sesión no invalida el refresh token en el servidor.** Los JWT son sin estado (así funciona la app):
    `logout` borra la cookie y la marca local, pero un refresh token robado seguiría valiendo hasta caducar
    (`REFRESH_TOKEN_DAYS`, 30). Mitigación futura: lista de revocación o versión de sesión por usuario (decidir en W6).
11. **Límite de registros por IP detrás de nginx.** `auth.register` usa `request.client.host`. Si uvicorn no recibe
    `--proxy-headers` y `--forwarded-allow-ips`, todos los clientes parecen la IP del proxy y comparten el límite.
    Revisar en W6 (afecta a la app igual que a la web).
12. **Si el logout falla por red**, la cookie queda en el navegador aunque la web se muestre como cerrada. Caso raro;
    en equipos compartidos conviene volver a cerrar sesión con conexión.
13. **Plan vencido = sin plan.** `active_subscription` solo devuelve planes activos y sin vencer, así que `/me` responde
    igual a "nunca tuvo plan" que a "se venció". La web dice "Sin plan activo" en ambos casos. Si se quiere "Tu plan venció
    el...", hace falta que `/me` exponga la última suscripción (cambio B3.1, decidir en W3).
14. **Consumo sin historial.** Solo existe el total usado (`traffic_used_bytes`). Gráficos por día requerirían una tabla
    de consumo nueva en el backend. No está en el plan; proponerlo si se quiere.
15. **Dispositivo revocado no se puede reutilizar.** `connection.py` conserva la fila con `revoked_at`; si el mismo nombre
    pide configuración, responde 403 "Dispositivo revocado". Para W4: al revocar, la UI debe avisar de que ese nombre
    queda bloqueado, o el backend debe permitir reactivarlo con otro nombre.
16. **El plan puede ser de otra compra.** `/me.plan` es el nombre del **último** plan comprado; los GB y días son la
    suma acumulada. La web muestra el total acumulado, no el de un plan concreto.
