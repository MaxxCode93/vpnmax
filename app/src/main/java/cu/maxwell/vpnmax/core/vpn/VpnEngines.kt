package cu.maxwell.vpnmax.core.vpn

import android.content.Context
import android.os.Build

/**
 * Qué motor atiende a cada protocolo.
 *
 * AmneziaWG y WireGuard estándar comparten motor (las claves de ofuscación son opcionales en la
 * config), así que el segundo modo no añade nada al APK. Un motor nuevo (OpenVPN, IKEv2…) se
 * enchufa aquí; entonces la pantalla deberá observar el estado del motor activo.
 */
object VpnEngines {
    fun forProtocol(context: Context, protocol: VpnProtocol): VpnEngine = when (protocol) {
        VpnProtocol.AMNEZIAWG, VpnProtocol.WIREGUARD -> AwgEngine.get(context)
        VpnProtocol.IKEV2 ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Ikev2Engine.get(context)
            } else {
                error("IKEv2 exige Android 11 o superior")
            }
    }
}
