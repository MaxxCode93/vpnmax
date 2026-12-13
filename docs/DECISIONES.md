# Decisiones del proyecto VPN Max

| # | Decisión | Estado | Nota |
|---|---|---|---|
| D1 | Protocolo de la app | Aprobado: OpenVPN para v1 (WireGuard se mantiene en el servidor para uso propio) | |
| D2 | Licencia del motor VPN | Pendiente | ICS OpenVPN es GPLv2: con app de código público no hay problema |
| D3 | Backend | Pendiente de confirmación: FastAPI | |
| D4 | Distribución | Aprobado: repo público + APK/Play | |
| D5 | Cobro | Pendiente | |
| D6 | Segundo VPS | Aprobado: no por ahora (5-8 clientes) | Riesgo asumido: VPN y correo comparten IP |

## Notas de implementación

- Version catalog obligatorio (`gradle/libs.versions.toml`): ninguna versión suelta en módulos.
- Gradle 9.8.0; AGP 9.5.3; Kotlin 2.5.0; Compose BOM 2026.12.00.
