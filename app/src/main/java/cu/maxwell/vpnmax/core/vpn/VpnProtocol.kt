package cu.maxwell.vpnmax.core.vpn

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build

/**
 * Modos de conexión que la app sabe manejar.
 *
 * [id] es un **contrato con el servidor** (`/connection/{id}` y `/connection/protocols`):
 * no se renombra nunca. Para añadir un modo: ver `docs/PLAN_PROTOCOLOS.md`.
 */
enum class VpnProtocol(val id: String, val label: String) {
    /** WireGuard con ofuscación: el modo por defecto y el más resistente a bloqueos. */
    AMNEZIAWG("amneziawg", "AmneziaWG"),

    /** WireGuard estándar: mismo motor, sin parámetros de ofuscación. */
    WIREGUARD("wireguard", "WireGuard"),

    /** IKEv2/IPsec nativo de Android (`Ikev2VpnProfile`): 0 KB extra, pero exige Android 11+. */
    IKEV2("ikev2", "IKEv2"),
    ;

    /** `false` si este dispositivo no puede usar el modo (el selector no lo ofrece). */
    fun isSupported(context: Context): Boolean = when (this) {
        IKEV2 -> Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            context.packageManager.hasSystemFeature(PackageManager.FEATURE_IPSEC_TUNNELS)
        else -> true
    }

    companion object {
        val DEFAULT = AMNEZIAWG

        fun fromId(id: String?): VpnProtocol? = entries.firstOrNull { it.id == id }
    }
}
