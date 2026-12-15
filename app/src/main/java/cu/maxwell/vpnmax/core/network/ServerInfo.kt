package cu.maxwell.vpnmax.core.network

import cu.maxwell.vpnmax.BuildConfig
import java.net.URI

/**
 * Identidad pública del servidor.
 *
 * El servidor se alcanza POR IP (el pin TLS y el endpoint del túnel dependen de
 * ella), así que la IP se mantiene en la configuración y en las conexiones. Lo
 * que el usuario ve, en cambio, es siempre [DISPLAY_NAME]: ni pantallas ni
 * mensajes de error deben mostrar la dirección real.
 */
object ServerInfo {
    const val DISPLAY_NAME = "vpnmax.com"

    private val uri: URI by lazy { URI(BuildConfig.API_BASE_URL) }

    /** Host real de la API (IP). Solo para conexiones, nunca para mostrar. */
    val apiHost: String get() = uri.host

    val apiPort: Int get() = if (uri.port > 0) uri.port else 443
}
