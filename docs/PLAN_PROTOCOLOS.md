# VPN Max — Plan maestro de protocolos (multi-protocolo)

> **Documento vivo y fuente de verdad** para añadir más modos de conexión a la app.
> Está escrito para que cualquier persona o IA pueda retomar el trabajo sin contexto previo.
> **Regla de oro:** al terminar cualquier tarea, actualiza la sección [11. Registro de progreso](#11-registro-de-progreso)
> y marca las casillas de la fase correspondiente. Si lo que ves aquí contradice el código, manda el código
> y corrige este documento.

Última revisión del estado: 2026-12-15 · rama base `main` · idioma del proyecto: **español** (código, comentarios,
commits y docs).

---

## 1. Objetivo

Que el usuario pueda **elegir el modo de conexión** (como en Windscribe): hoy solo existe AmneziaWG; queremos
sumar WireGuard, OpenVPN, IKEv2 y, si hace falta, un modo "sigiloso", **sin engordar el APK** y **sin romper**
lo que ya funciona (cuotas, un dispositivo por plan, corte automático).

Aclaración de vocabulario que evita errores: **UDP y TCP no son protocolos VPN**, son transportes. OpenVPN puede
ir por UDP o por TCP; WireGuard solo va por UDP.

## 2. Principios no negociables

1. **Tamaño mínimo.** El APK actual pesa ~5 MB (solo `arm64-v8a`, R8 y resource shrinking activos). Cada
   dependencia nueva se mide antes y después. Se prefieren, por este orden: (a) lo que ya está en el APK,
   (b) APIs nativas de Android, (c) librerías pequeñas, (d) librerías grandes solo si no hay alternativa.
2. **Una sola VPN activa a la vez** (limitación de Android). Cambiar de modo exige estar desconectado.
3. **La cuota manda.** Todo protocolo nuevo debe medirse y cortarse igual que AmneziaWG. Un modo que no se
   contabiliza es un agujero para saltarse el plan. **Ningún protocolo se expone al usuario hasta que el servidor
   lo mida** (ver §7).
4. **Por defecto, nada nuevo.** El servidor decide qué modos existen (`GET /connection/protocols`); si no
   responde o falla, la app se comporta exactamente como hoy (solo AmneziaWG).
5. **Cambios pequeños y reversibles**, una rama por fase, commits en español.
6. **El estado del túnel es único** (`AwgEngine.isUp`-style `StateFlow`) y la interfaz solo lo observa.

## 3. Estado actual (verificado en el repo)

### App (`app/`, paquete `cu.maxwell.vpnmax`)
- Compose + Material 3; deps: Compose, OkHttp, `security-crypto`, módulo `:tunnel`. Sin Hilt/Room/Retrofit.
- `core/vpn/AwgEngine.kt`: **singleton por proceso** (`AwgEngine.get(ctx)`), envuelve `GoBackend` del módulo
  `tunnel/` (amneziawg-android vendorizado). Expone `isUp: StateFlow<Boolean>`, `connect(raw)`, `disconnect()`,
  `refreshState()`, `traffic()`.
- `core/vpn/VpnNotification.kt`: notificación persistente con botón **Detener**. El servicio VPN
  (`GoBackend.VpnService`) corre en primer plano (`systemExempted`) y atiende `ACTION_STOP`.
- `core/network/ApiClient.kt`: `amneziawgConfig()` → `GET /connection/amneziawg?device=android`.
- `ui/status/StatusScreen.kt`: toda la lógica de conectar/desconectar (`startTunnel`, `stopTunnel`, `toggle`).
- `AwgConfig.parse` ya no se usa para conectar (el motor interpreta el texto con `Config.parse`).

### Módulo `tunnel/`
- Copia de amneziawg-android (Apache-2.0). `GoBackend.java` lleva **cambios propios**: proveedor de notificación,
  `ACTION_STOP`, `enterForeground/leaveForeground`. Si se actualiza desde el original, hay que reaplicarlos.
- **Los parámetros de ofuscación (Jc, Jmin, Jmax, S1, S2, H1–H4…) son opcionales** (`Optional<>` en
  `Interface.java`; solo se emiten si están presentes). Por tanto **el mismo motor habla WireGuard estándar**
  si la config no los incluye. Esto hace que WireGuard cueste **0 KB** extra.

### Backend (`backend/`, FastAPI)
- `awg.py`: claves Curve25519 por dispositivo, IP fija `10.66.66.x`, `build_config()` (con ofuscación).
- `routers/connection.py`: `/connection/amneziawg` (crea dispositivo en el primer uso, valida plan/cuota/límite de
  dispositivos), `/connection/peers` (interno: peers que deben existir en `awg0`), `/connection/usage` (interno:
  suma consumo), `/connection/profile` (OpenVPN, respaldo de escritorio), `/connection/authenticate` (OpenVPN).
- `ovpn.py`: plantilla `.ovpn` con usuario/contraseña. **No** hay certificado por usuario todavía.
- `config.py`: `awg_endpoint`, `awg_port=4443`, `awg_subnet=10.66.66`, `awg_params`, `ovpn_port=443`…

### Servidor (VPS; **no está en el repo**)
- AmneziaWG `awg0` en `10.66.66.0/24`, UDP 4443. nginx → FastAPI `127.0.0.1:8000` (HTTPS 8443 con cert propio).
- `vpnmax-awg-sync.timer` (cada 60 s): sincroniza peers de `awg0` desde `/connection/peers` y suma el consumo a
  `/connection/usage`. **Este script vive solo en el VPS**; cualquier protocolo nuevo que use una interfaz
  distinta necesita su propia sincronización (ver §7).
- wg-easy (WireGuard) está desplegado para uso propio del dueño (según `docs/PLAN.md`); **no** alimenta la app.

### Documentos desactualizados (avisar al tocarlos)
- `docs/DECISIONES.md` D1 dice "OpenVPN para v1". La realidad es **AmneziaWG**. `docs/PLAN.md` describe el plan
  original con OpenVPN. Este documento prevalece para todo lo relativo a protocolos.

## 4. Matriz de protocolos

| Modo | Coste en APK | Servidor | Android | Resistencia a bloqueo | Prioridad |
|---|---|---|---|---|---|
| **AmneziaWG** (hoy) | ya incluido | `awg0` UDP 4443 | 8.0+ | alta (ofuscado) | — |
| **WireGuard** estándar | **0 KB** (mismo motor) | interfaz `wg0` nueva | 8.0+ | baja (firma conocida) | **Fase 1** |
| **OpenVPN TCP 443 / UDP** | medio-alto (motor nativo + OpenSSL, varios MB en arm64; medir) | ya hay plantilla; falta CA por usuario | 8.0+ | media (TCP 443 ayuda) | Fase 2 |
| **IKEv2/IPsec** | **0 KB** (API nativa `Ikev2VpnProfile`) | strongSwan + certificados/EAP | **11+** (API 30) | media | Fase 3 |
| **Sigilo** (Shadowsocks, VLESS/Reality, Hysteria) | alto (10+ MB con Xray/sing-box; medir) | servidor nuevo | 8.0+ | muy alta | Fase 4 (evaluar) |

Notas de decisión:
- El contexto del proyecto (Cuba) hace que **resistir bloqueos pese más que ofrecer variedad**. WireGuard plano es
  cómodo pero fácil de bloquear: sirve como opción rápida, no como sustituto de AmneziaWG.
- IKEv2 nativo **exige API 30** (Android 11); con `minSdk 26` hay que ocultarlo en Android 8–10.
- Licencia: ics-openvpn es GPLv2. El repo es público, así que es compatible (D2 de `DECISIONES.md`). Si algún día la
  app fuera cerrada, habría que revisar.

## 5. Arquitectura objetivo

### 5.1 App

```
core/vpn/
  VpnProtocol.kt     enum de modos: id estable, etiqueta visible, endpoint de config
  VpnEngine.kt       interfaz: isUp (StateFlow), connect(raw), disconnect(), refreshState(), traffic()
  AwgEngine.kt       implementa VpnEngine (AmneziaWG y WireGuard: mismo motor)
  VpnEngines.kt      fábrica: protocolo -> motor (hoy ambos -> AwgEngine)
  ProtocolStore.kt   modo elegido, SharedPreferences simple (no DataStore: ahorra tamaño)
core/network/ApiClient.kt
  protocols()                lista de modos que el servidor ofrece
  connectionConfig(protocol) config del modo elegido
ui/status/StatusScreen.kt    selector de modo (deshabilitado al conectar) y flujo único conectar/desconectar
```

Reglas:
- La **notificación y el servicio** de primer plano pertenecen al motor. Cada motor nuevo debe
  (a) mostrar la misma notificación con **Detener** y (b) publicar su estado en un `StateFlow`.
- `VpnProtocol.id` es **contrato con el servidor** (`/connection/{id}`): nunca se renombra.
- El modo elegido se guarda localmente y **se valida contra `/connection/protocols`**: si el servidor deja de
  ofrecerlo, la app vuelve a AmneziaWG sin avisar con errores.

### 5.2 API (contrato)

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/connection/protocols` | `[{"id":"amneziawg","name":"AmneziaWG"}, …]` solo los modos **activos y medidos** |
| GET | `/connection/amneziawg?device=` | config AmneziaWG (existe) |
| GET | `/connection/wireguard?device=` | config WireGuard estándar (Fase 1). **503** si el modo no está configurado |
| GET | `/connection/peers?proto=amneziawg\|wireguard` | interno; sin `proto` = `amneziawg` (compatibilidad) |
| POST | `/connection/usage` | interno (existe): suma consumo por correo |
| futuros | `/connection/openvpn`, `/connection/ikev2` | Fases 2 y 3 |

Todos los endpoints de config aplican las mismas reglas: plan activo, cuota > 0, límite de dispositivos, dispositivo no
revocado. **El dispositivo es el mismo para todos los modos** (un plan = un dispositivo, sea cual sea el modo).

### 5.3 Direccionamiento WireGuard estándar (sin migración de BD)
- Se **reutiliza el par de claves** del dispositivo (`wg_private_key`/`wg_public_key`).
- IP del túnel en otra subred: `wg_subnet` (por defecto `10.66.67`) + **el último octeto de `wg_ip`**.
  Ej.: `10.66.66.7` en AmneziaWG ⇒ `10.66.67.7` en WireGuard. Así no hay columna nueva ni conflicto de rutas.
- Puerto del servidor: `wg_port` (por defecto `51820`), clave pública propia: `wg_server_public_key`.
- Mientras `wg_server_public_key` esté vacío, el modo **no existe** (no aparece en `/connection/protocols`).

## 6. Fases

Convención: `[ ]` pendiente · `[~]` en curso · `[x]` hecho. Cada fase termina con criterio de aceptación.

### Fase 0 — Base (hecha)
- [x] AmneziaWG operativo con cuotas, corte y un dispositivo por plan.
- [x] Notificación persistente con **Detener**; `AwgEngine` singleton con `isUp`.
- [x] UI: cuenta, tráfico en vivo, planes ilimitados, modal Acerca de.

### Fase 1 — Abstracción de motor + WireGuard estándar (dos modos)
Rama: `feature/multiprotocolo`.
- [x] `VpnProtocol`, `VpnEngine`, `VpnEngines`, `ProtocolStore` en la app.
- [x] `AwgEngine` implementa `VpnEngine` (sin cambiar su comportamiento).
- [x] `ApiClient.protocols()` y `connectionConfig(protocol)`; `amneziawgConfig()` desaparece.
- [x] `StatusScreen`: flujo de conexión por modo + selector compacto (`ProtocolSelector`; oculto si solo hay un
      modo; deshabilitado mientras hay túnel o se está conectando).
- [x] Backend: `wg_*` en `config.py`, `build_wireguard_config()` en `awg.py`, endpoints `/connection/protocols` y
      `/connection/wireguard`, `proto` en `/connection/peers`, `_device_for_config()` compartido.
- [x] Tests de backend (`backend/tests/test_protocolos.py`, 9 casos; la suite completa pasa: 19).
- [x] `docs/API.md` y README actualizados.
- [x] **Compilar la app**: confirmado por el dueño (2026-12-16), compila y funciona.
- [ ] **Medir el APK** y comprobar que no crece respecto a antes (§8). *Sin dato todavía: anotar el tamaño en el registro.*
- [x] **Servidor (manual, fuera del repo): §7 hecho por el dueño** (2026-12-16): `wg0`, sincronización y consumo.
      *El script de sincronización de `wg0` vive solo en el VPS; si se reconstruye el servidor, repetir §7.*
- [x] Prueba real en un móvil con los dos modos: el dueño confirma que **todo funciona** (2026-12-16).
- Aceptación: con el servidor preparado, la app muestra dos modos, conecta con ambos desde un móvil real, la
  notificación y **Detener** funcionan en ambos, el consumo de WireGuard se suma a la cuota, y el APK **no crece**
  (comparar con el de `main`).

### Fase 2 — OpenVPN (TCP 443 y UDP)
- [ ] **Medir primero:** probar el motor candidato en una rama desechable y anotar el tamaño del APK (arm64).
      Si añade demasiado, valorar `openvpn3`/alternativa antes de seguir.
- [ ] Servidor: CA propia y **certificado por dispositivo** (hoy no hay), `tls-crypt`, revocación, y contabilidad de
      consumo (`client-disconnect` → `/connection/usage`, ya existe el endpoint).
- [ ] Backend: `/connection/openvpn?transport=tcp|udp`; que `/authenticate` aplique plan y cuota (ya lo hace).
- [ ] App: `VpnEngine` para OpenVPN con la **misma** notificación/Detener y `StateFlow`.
- Aceptación: conecta por TCP 443 y UDP; la cuota se corta; el APK crece lo mínimo medido y documentado aquí.

### Fase 3 — IKEv2 nativo (Android 11+)
- [ ] Servidor strongSwan (cert del servidor + EAP o certificados de cliente) y medición de consumo.
- [ ] App: `Ikev2VpnProfile` vía `VpnManager`; ocultar el modo en Android < 11.
- [ ] Ojo: es **otro** mecanismo de VPN del sistema (no `VpnService`); revisar cómo se obtiene estado y tráfico.
- Aceptación: conecta en Android 11+, **0 KB** extra, cuota respetada.

### Fase 4 — Modo sigiloso (opcional, evaluar)
- [ ] Decidir entre Shadowsocks / VLESS-Reality / Hysteria por **tamaño y eficacia** en la red real del usuario.
- [ ] Solo si hay bloqueos que los modos anteriores no superan.

### Fase 5 — Cierre
- [ ] Medir y registrar tamaño final por ABI; revisar R8 (reglas necesarias por cada motor).
- [ ] QA en 2 dispositivos: cambio de modo, reconexión, Detener, cuota agotada, plan vencido.
- [ ] Actualizar `DECISIONES.md`, `PLAN.md` y README (quitar la referencia a "OpenVPN para v1").

## 7. Runbook del servidor para WireGuard estándar (Fase 1) — **manual**

> Esto **no** se puede hacer desde el repo. Lo ejecuta quien administre el VPS. Hasta completarlo, **no** definir
> `WG_SERVER_PUBLIC_KEY` (el modo sigue oculto, que es lo seguro).

1. Crear la interfaz `wg0` con `wg-quick` (o el contenedor que se use), **subred `10.66.67.0/24`**, UDP **51820**
   (abrir en el firewall) y NAT de salida como `awg0`. Anotar su clave pública.
2. **Sincronización de peers:** copiar el script `vpnmax-awg-sync` a una variante que consulte
   `GET /connection/peers?proto=wireguard` y aplique los peers a `wg0` (`wg set wg0 peer <pubkey> allowed-ips <ip>/32`),
   retirando los que ya no vengan en la lista. Mismo temporizador (60 s).
3. **Medición de consumo (imprescindible):** en cada pasada, leer `wg show wg0 transfer` (bytes por clave pública),
   convertir clave pública → correo (los peers traen `email`) y enviar la diferencia a `POST /connection/usage`
   con `X-Internal-Token`, igual que ya se hace con `awg0`. Sin esto, WireGuard permite saltarse la cuota.
4. En el `.env` de la API: `WG_SERVER_PUBLIC_KEY=<clave de wg0>` (y opcionalmente `WG_PORT`, `WG_SUBNET`,
   `WG_ENDPOINT`). Reiniciar el contenedor `vpnmax-api`.
5. Probar con un móvil: `/connection/protocols` debe listar `wireguard`; conectar; comprobar que el consumo sube en
   `/me` y que, al agotar la cuota, el peer desaparece de `wg0`.

Los mismos 5 pasos sirven de plantilla para cualquier interfaz futura.

## 8. Cómo medir el tamaño del APK (obligatorio en cada fase)

```bash
./gradlew :app:assembleRelease
ls -l app/build/outputs/apk/release/*.apk          # tamaño del APK
unzip -l app/build/outputs/apk/release/*.apk | sort -k1 -n -r | head   # qué pesa más
```
Anotar el resultado en el [registro](#11-registro-de-progreso). El CI (`release.yml`) publica el APK firmado: se puede
comparar el asset de `main` con el de la rama. **Ahora mismo: ~5 MB** (dato del README; re-medir al inicio de la Fase 1).

Medidas generales de ahorro ya activas o a mantener: `isMinifyEnabled`/`isShrinkResources` en release, solo
`arm64-v8a`, sin iconos extendidos de Material, sin librerías de DI/BD/red adicionales, SharedPreferences en vez de
DataStore, dibujo propio en `Canvas` en vez de imágenes o Lottie.

## 9. Entorno y trampas conocidas (leer antes de tocar código)

- El entorno de trabajo asistido **no tenía Android SDK**: los cambios de la app se revisaron a mano y **no estaban
  compilados** hasta que corra el CI (`build.yml`) o un `./gradlew :app:assembleDebug` local. **Compila siempre
  antes de dar nada por bueno.** Los tests de backend sí se pueden ejecutar (`pytest` en `backend/`).
- Compilar el módulo `tunnel` exige **Go 1.25**, NDK y CMake (lo hace el CI).
- `GoBackend.VpnService` solo permite **una** instancia; `AwgEngine` es singleton por eso (la actividad se recrea,
  el túnel no).
- Android 13+: la notificación necesita el permiso `POST_NOTIFICATIONS` (la app lo pide al abrir). Sin él, la VPN
  funciona pero la notificación no se ve.
- `foregroundServiceType="systemExempted"` para el servicio VPN: **verificar contra la documentación vigente**
  antes de publicar en Play.
- El servidor se alcanza **por IP** (pin TLS y endpoint del túnel). La interfaz nunca muestra la IP: usa
  `ServerInfo.DISPLAY_NAME`.
- Hay un hook de sesión que pide **commit y push** al terminar; los commits terminan con las líneas de atribución
  que indique el entorno.

## 10. Riesgos abiertos

1. **Cuota sin medir en un modo nuevo** (el más serio): ver §2.3 y §7.3.
2. **Bloqueo por firma de WireGuard estándar:** el modo puede no servir en la red real; AmneziaWG sigue siendo el
   modo por defecto.
3. **Tamaño del motor OpenVPN** (Fase 2): puede contradecir el principio 1; por eso se mide antes de integrar.
4. **IKEv2 nativo** cambia el modelo (no es `VpnService`): estado, tráfico y notificación se resuelven distinto.
5. **Un solo VPS** para web, correo y VPN (riesgo ya señalado en `PLAN.md`).

## 11. Registro de progreso

> Añadir una línea por cada avance (fecha · fase · qué se hizo · qué falta · tamaño del APK si aplica).
> No borrar líneas antiguas.

| Fecha | Fase | Hecho | Pendiente / notas |
|---|---|---|---|
| 2026-12-15 | 0 | Notificación persistente, `AwgEngine` singleton, UI de cuenta/tráfico, modal Acerca de, fusionado en `main` | No compilado en el entorno de trabajo; confirmar con CI |
| 2026-12-15 | 1 | Plan maestro escrito | — |
| 2026-12-16 | 1 | Código de la Fase 1 en `feature/multiprotocolo`: backend (`/connection/protocols`, `/connection/wireguard`, `peers?proto=`) con 19 tests pasando; app (`VpnProtocol`, `VpnEngine`, `VpnEngines`, `ProtocolStore`, `ProtocolSelector`, `StatusScreen`) | App **sin compilar**; falta medir APK, preparar `wg0` en el VPS (§7) y probar en móvil |
| 2026-12-16 | 1 | **Fase 1 cerrada**: el dueño compiló, preparó `wg0` (§7), activó `WG_SERVER_PUBLIC_KEY` y probó los dos modos en móvil: todo funciona. Fusionado en `main` (`56eb454`) | Falta anotar el tamaño del APK. Siguiente: decidir Fase 2 (OpenVPN) o Fase 3 (IKEv2) |

## 12. Preguntas abiertas para el dueño

- ¿Se quiere ocultar el selector cuando solo haya un modo disponible? (Propuesta: sí.)
- ¿Prioridad real tras WireGuard: OpenVPN TCP 443 (más resistente, más peso) o IKEv2 nativo (0 KB, solo Android 11+)?
- ¿Se puede probar en la red real si WireGuard estándar funciona o ya está bloqueado?
- ¿Qué tamaño máximo de APK se considera aceptable (hoy ~5 MB)?
