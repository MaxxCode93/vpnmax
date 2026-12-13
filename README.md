# VPN Max

App Android (Kotlin) + backend del servicio **VPN Max**. Paquete `cu.maxwell.vpnmax`.

## Estado

- **F0** en curso: servidor (WireGuard ya operativo, OpenVPN pendiente) y estructura del proyecto.
- App: esqueleto funcional (login visual, tema propio, almacén de tokens cifrado).

## Estructura

```
app/                    módulo Android (Compose, Material 3)
app/src/main/java/cu/maxwell/vpnmax/
├─ MainActivity.kt
├─ ui/theme/             paleta y tema propio
├─ ui/login/             pantalla de acceso con efectos propios
├─ core/crypto/          TokenStore (EncryptedSharedPreferences + Keystore)
└─ core/network/         cliente HTTP
gradle/libs.versions.toml  version catalog (una sola fuente de versiones)
docs/PLAN.md            plan completo, decisiones y fases
```

## Requisitos

- JDK 21
- Android Studio reciente (AGP 9.5.3, Gradle 9.8.0)
- Sin emulador obligatorio para compilar: `./gradlew :app:assembleDebug`

## Cómo compilar

```bash
./gradlew :app:assembleDebug
```

Si el `gradle-wrapper.jar` no está en el repo (binario), Android Studio lo regenera al abrir el proyecto, o:

```bash
gradle wrapper --gradle-version 9.8.0
```

## Seguridad

- La contraseña del usuario **nunca** se guarda en el dispositivo: solo tokens en `EncryptedSharedPreferences` (AES-256-GCM con clave del Keystore).
- `usesCleartextTraffic=false`.
- Sin claves ni secretos en el APK.
