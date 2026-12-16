package cu.maxwell.vpnmax.core.vpn

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import kotlin.concurrent.thread

/** Botón "Detener" de la notificación del modo IKEv2 (el servicio de VPN es del sistema, no nuestro). */
class VpnStopReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        val pending = goAsync()
        thread(name = "ikev2-stop") {
            try {
                Ikev2Engine.get(context).disconnect()
            } catch (exc: Exception) {
                Log.w("VpnStopReceiver", "no se pudo detener: ${exc.message}")
            } finally {
                pending.finish()
            }
        }
    }
}
