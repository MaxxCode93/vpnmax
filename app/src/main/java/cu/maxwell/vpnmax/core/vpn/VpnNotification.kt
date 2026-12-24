package cu.maxwell.vpnmax.core.vpn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import cu.maxwell.vpnmax.MainActivity
import cu.maxwell.vpnmax.R
import cu.maxwell.vpnmax.core.network.ServerInfo
import org.amnezia.awg.backend.GoBackend

/**
 * Notificación persistente mientras el túnel está activo.
 *
 * El servicio VPN corre en primer plano con ella, así que Android no la puede
 * descartar con un deslizamiento: la única forma de quitarla es detener la VPN,
 * con el botón "Detener" o desde la app. Muestra solo el estado y el tiempo
 * conectado; no incluye protocolo ni latencia.
 */
object VpnNotification : GoBackend.NotificationProvider {

    private const val CHANNEL_ID = "vpn_status"
    private const val ID = 1001
    @Volatile
    private var sessionStartedAtMs: Long = 0L

    fun markSessionStarted() {
        sessionStartedAtMs = System.currentTimeMillis()
    }

    fun clearSession() {
        sessionStartedAtMs = 0L
    }

    override fun getNotificationId(): Int = ID

    override fun buildNotification(context: Context, stopAction: PendingIntent): Notification {
        ensureChannel(context)
        if (sessionStartedAtMs == 0L) {
            sessionStartedAtMs = System.currentTimeMillis()
        }

        val open = PendingIntent.getActivity(
            context,
            0,
            Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

        val builder = Notification.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_vpn)
            .setContentTitle("VPN Max · Conectado")
            .setContentText("Conectado a ${ServerInfo.DISPLAY_NAME}")
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(true)
            .setWhen(sessionStartedAtMs)
            .setUsesChronometer(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            .addAction(
                Notification.Action.Builder(null, "Detener", stopAction).build(),
            )
        // Android 12+: se muestra al instante en lugar de esperar 10 s.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            builder.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
        }
        return builder.build()
    }

    private fun ensureChannel(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        if (manager.getNotificationChannel(CHANNEL_ID) != null) return
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL_ID, "Estado de la VPN", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Aviso permanente mientras la VPN está activa, con el botón para detenerla."
                setShowBadge(false)
            },
        )
    }
}
