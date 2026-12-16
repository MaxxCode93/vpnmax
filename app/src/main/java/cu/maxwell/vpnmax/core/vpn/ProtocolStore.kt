package cu.maxwell.vpnmax.core.vpn

import android.content.Context

/**
 * Modo de conexión elegido. SharedPreferences simple (sin DataStore): no es un secreto y así la app
 * no gana peso. El servidor manda: la pantalla ignora una elección que `/connection/protocols` ya no ofrece.
 */
object ProtocolStore {
    private const val FILE = "vpnmax_prefs"
    private const val KEY = "protocol"

    fun get(context: Context): VpnProtocol =
        VpnProtocol.fromId(
            context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE).getString(KEY, null),
        ) ?: VpnProtocol.DEFAULT

    fun set(context: Context, protocol: VpnProtocol) {
        context.applicationContext.getSharedPreferences(FILE, Context.MODE_PRIVATE)
            .edit().putString(KEY, protocol.id).apply()
    }
}
