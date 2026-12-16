package cu.maxwell.vpnmax.core.vpn

import kotlinx.coroutines.flow.StateFlow

/**
 * Lo que la pantalla necesita de un motor de VPN, sea cual sea el protocolo.
 *
 * Reglas para cualquier motor nuevo (ver `docs/PLAN_PROTOCOLOS.md`):
 *  - muestra la notificación persistente con **Detener** mientras el túnel esté arriba;
 *  - publica su estado en [isUp], también cuando se detiene desde fuera de la pantalla;
 *  - `connect` y `disconnect` bloquean: se llaman desde un hilo de fondo.
 */
interface VpnEngine {

    /** `true` mientras el túnel está arriba. */
    val isUp: StateFlow<Boolean>

    /**
     * Sube el túnel con la configuración que devuelve la API. Lanza si no se puede.
     * Si el motor necesita el permiso del sistema, lanza [VpnConsentRequired]: la pantalla muestra
     * ese diálogo y vuelve a llamar a `connect` con la misma config.
     */
    @Throws(Exception::class)
    fun connect(rawConfig: String)

    /** Baja el túnel. */
    @Throws(Exception::class)
    fun disconnect()

    /** Lee el estado real (sin cambiar nada) y lo devuelve. */
    fun isRunning(): Boolean

    /** Bytes totales (recibidos, enviados) desde que subió el túnel, o `null` si no se pueden leer. */
    fun traffic(): Pair<Long, Long>?
}
