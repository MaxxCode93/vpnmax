package cu.maxwell.vpnmax.core.network

import cu.maxwell.vpnmax.core.vpn.TunnelTimeout
import java.io.IOException
import java.net.SocketTimeoutException
import javax.net.ssl.SSLException
import org.amnezia.awg.backend.BackendException
import org.amnezia.awg.config.BadConfigException

/**
 * Última barrera para que la IP real del servidor no llegue a la pantalla:
 * cualquier dirección IPv4 (con o sin puerto) se sustituye por el nombre público.
 */
object Redact {
    private val IPV4 = Regex("""\b(?:\d{1,3}\.){3}\d{1,3}\b(?::\d{1,5})?""")
    private val PORT_NOTE = Regex("""\s*\((?:port|puerto)\s+\d+\)""", RegexOption.IGNORE_CASE)

    fun ip(text: String): String =
        IPV4.replace(PORT_NOTE.replace(text, ""), ServerInfo.DISPLAY_NAME)
}

/**
 * Textos de error para el usuario. Ninguno muestra detalles técnicos ni la IP:
 * se nombra al servidor como [ServerInfo.DISPLAY_NAME], y todo pasa por [Redact].
 */
object UserMessages {
    private const val SERVER = ServerInfo.DISPLAY_NAME

    /** Errores de la API y de la red (peticiones normales). */
    fun forApi(exc: Throwable): String = Redact.ip(
        when (exc) {
            is ApiException -> forStatus(exc)
            is SSLException -> "No se pudo verificar la identidad de $SERVER. Actualiza la app."
            is SocketTimeoutException -> "$SERVER tardó demasiado en responder. Revisa tu conexión."
            is IOException -> "No se pudo contactar con $SERVER. Revisa tu conexión a internet."
            else -> "Ocurrió un error inesperado. Inténtalo de nuevo."
        },
    )

    /** Pantalla de acceso: los textos propios del formulario tienen prioridad. */
    fun forLogin(exc: Throwable): String = Redact.ip(
        when ((exc as? ApiException)?.status) {
            401 -> "Correo o contraseña incorrectos."
            403 -> "Esa cuenta está suspendida."
            422 -> "Revisa el correo y usa 8 caracteres o más."
            else -> forApi(exc)
        },
    )

    /** Creación de cuenta. */
    fun forRegister(exc: Throwable): String = Redact.ip(
        when ((exc as? ApiException)?.status) {
            409 -> "Ese correo ya tiene cuenta. Prueba a entrar."
            422 -> "Revisa el correo y usa 8 caracteres o más."
            429 -> "Demasiados registros desde esta conexión. Espera unos minutos."
            else -> forApi(exc)
        },
    )

    /** Compra de planes. */
    fun forPurchase(exc: Throwable): String = Redact.ip(
        when (val api = exc as? ApiException) {
            null -> forApi(exc)
            else -> when (api.status) {
                404 -> "Ese plan ya no está disponible. Elige otro."
                409 -> api.detail ?: "Ya tienes una solicitud pendiente."
                else -> forApi(exc)
            }
        },
    )

    /** Arranque y parada del túnel. */
    fun forTunnel(exc: Throwable): String = Redact.ip(
        when (exc) {
            is BackendException -> when (exc.reason) {
                BackendException.Reason.VPN_NOT_AUTHORIZED ->
                    "Android no autorizó la VPN. Acepta el permiso para conectar."
                BackendException.Reason.DNS_RESOLUTION_FAILURE ->
                    "No se pudo resolver $SERVER. Revisa tu conexión a internet."
                BackendException.Reason.UNABLE_TO_START_VPN,
                BackendException.Reason.TUN_CREATION_ERROR ->
                    "Este dispositivo no pudo crear el túnel. Reinicia la app e inténtalo otra vez."
                BackendException.Reason.GO_ACTIVATION_ERROR_CODE ->
                    "El motor del túnel no pudo arrancar. Inténtalo de nuevo."
                BackendException.Reason.TUNNEL_MISSING_CONFIG ->
                    "Falta la configuración del túnel. Inténtalo de nuevo."
                else -> "No se pudo establecer el túnel. Inténtalo de nuevo."
            }
            is TunnelTimeout ->
                "No se pudo establecer la conexión en este modo. Revisa tu internet o prueba otro modo."
            is SecurityException ->
                "Android no autorizó la VPN. Acepta el permiso para conectar."
            is BadConfigException, is IllegalStateException ->
                "La configuración recibida no es válida. Avisa al administrador."
            else -> forApi(exc)
        },
    )

    private fun forStatus(e: ApiException): String {
        // `detail` es el texto en español que ya redacta el backend (sin datos técnicos).
        val detail = e.detail
        return when (e.status) {
            401 -> "Tu sesión caducó. Vuelve a entrar."
            402 -> detail ?: "No tienes un plan activo con datos disponibles."
            403 -> detail ?: "Acceso denegado."
            404 -> "No se encontró lo que se pidió."
            409 -> detail ?: "Alcanzaste el límite de dispositivos de tu plan."
            422 -> "Revisa los datos e inténtalo de nuevo."
            429 -> detail ?: "Demasiados intentos. Espera unos minutos."
            503 -> detail ?: "Este modo de conexión no está disponible ahora. Prueba con otro."
            in 500..599 -> "$SERVER tiene un problema ahora mismo. Inténtalo en unos minutos."
            else -> "No se pudo completar la solicitud."
        }
    }
}
