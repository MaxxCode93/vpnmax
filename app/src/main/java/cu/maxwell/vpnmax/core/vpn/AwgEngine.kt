package cu.maxwell.vpnmax.core.vpn

import android.content.Context
import android.util.Log
import org.amnezia.awg.backend.Backend
import org.amnezia.awg.backend.GoBackend
import org.amnezia.awg.backend.Tunnel
import org.amnezia.awg.config.Config
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.ByteArrayInputStream

/**
 * Motor AmneziaWG dentro de la app.
 *
 * Reutiliza el backend oficial (`amneziawg-android`): `GoBackend` crea y controla
 * su propio `VpnService`, y `Config` interpreta la configuración que devuelve la
 * API (clave privada, IP fija, parámetros de ofuscación y peer del servidor).
 * La app deja de necesitar OpenVPN Connect.
 */
class AwgEngine private constructor(context: Context) : VpnEngine {

    private val appContext = context.applicationContext
    private val backend: Backend = GoBackend(appContext)
    private val tunnel = AwgTunnel { state ->
        currentState = state
        _isUp.value = state == Tunnel.State.UP
        Log.i(TAG, "estado del túnel: $state")
    }

    private val _isUp = MutableStateFlow(false)

    /**
     * `true` mientras el túnel está arriba. Cambia también cuando se detiene desde fuera de
     * la pantalla (botón "Detener" de la notificación), por eso la interfaz lo observa.
     */
    override val isUp: StateFlow<Boolean> = _isUp.asStateFlow()

    init {
        // Notificación persistente con el botón de detener mientras haya túnel.
        GoBackend.setNotificationProvider(VpnNotification)
    }

    /** Último estado conocido del túnel (lo actualiza el backend). */
    var currentState: Tunnel.State = Tunnel.State.DOWN

    /** Nombre del túnel: fijo, es el que usa el backend para identificarlo. */
    val tunnelName: String = tunnel.name

    /**
     * Sube el túnel con la configuración recibida de la API.
     * Lanza si la config no se puede interpretar; el llamador decide qué mostrar.
     */
    @Throws(Exception::class)
    override fun connect(rawConfig: String) {
        val config = Config.parse(ByteArrayInputStream(rawConfig.toByteArray()))
        backend.setState(tunnel, Tunnel.State.UP, config)
        currentState = backend.getState(tunnel)
        _isUp.value = currentState == Tunnel.State.UP
    }

    /** Baja el túnel (no toca la configuración guardada en el servidor). */
    @Throws(Exception::class)
    override fun disconnect() {
        backend.setState(tunnel, Tunnel.State.DOWN, null)
        currentState = backend.getState(tunnel)
        _isUp.value = currentState == Tunnel.State.UP
    }

    override fun isRunning(): Boolean = refreshState() == Tunnel.State.UP

    /** Refresca el estado real sin cambiar nada, para pintar la pantalla. */
    fun refreshState(): Tunnel.State {
        return try {
            currentState = backend.getState(tunnel)
            _isUp.value = currentState == Tunnel.State.UP
            currentState
        } catch (exc: Exception) {
            Log.w(TAG, "no se pudo leer el estado: ${exc.message}")
            currentState
        }
    }

    /** Datos de tráfico del túnel en marcha (rx/tx y última conexión). */
    fun statistics(): String {
        return try {
            val stats = backend.getStatistics(tunnel)
            "rx ${stats.totalRx()} B · tx ${stats.totalTx()} B"
        } catch (exc: Exception) {
            "sin datos de tráfico"
        }
    }

    /**
     * Bytes totales (recibidos, enviados) desde que subió el túnel, o `null`
     * si no se pueden leer. La interfaz lo usa para calcular la velocidad en vivo.
     */
    override fun traffic(): Pair<Long, Long>? {
        return try {
            val stats = backend.getStatistics(tunnel)
            Pair(stats.totalRx(), stats.totalTx())
        } catch (exc: Exception) {
            null
        }
    }

    private class AwgTunnel(private val onChange: (Tunnel.State) -> Unit) : Tunnel {
        override fun getName(): String = NAME

        override fun onStateChange(newState: Tunnel.State) {
            onChange(newState)
        }
    }

    companion object {
        private const val TAG = "AwgEngine"
        private const val NAME = "vpnmax"

        @Volatile
        private var instance: AwgEngine? = null

        /**
         * Un solo motor por proceso: el túnel y la notificación sobreviven a la actividad,
         * así que la pantalla debe reencontrar el mismo estado al volver a abrirse.
         */
        fun get(context: Context): AwgEngine =
            instance ?: synchronized(this) {
                instance ?: AwgEngine(context).also { instance = it }
            }
    }
}
