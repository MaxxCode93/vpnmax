package cu.maxwell.vpnmax.core.vpn

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Ikev2VpnProfile
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.VpnManager
import android.os.Build
import android.os.SystemClock
import android.util.Log
import androidx.annotation.RequiresApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.security.cert.CertificateException
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate

/**
 * IKEv2/IPsec con la API nativa de Android 11+ (`Ikev2VpnProfile` + `VpnManager`): 0 KB extra.
 *
 * Es una VPN **del sistema**, no un `VpnService` de la app, así que no hay GoBackend ni servicio
 * propio: el estado se lee con una `NetworkCallback` de transporte VPN, la notificación con el botón
 * "Detener" la publica este motor (el servicio no es nuestro) y el tráfico no se puede medir
 * desde la app (`traffic()` devuelve `null` y la pantalla oculta el mosaico).
 *
 * La config llega como JSON: `server`, `identity`, `username`, `password` y `ca_pem`. La CA propia
 * es el único ancla de confianza del perfil, así que el certificado del servidor no depende del
 * almacén del teléfono.
 */
@RequiresApi(Build.VERSION_CODES.R)
class Ikev2Engine private constructor(context: Context) : VpnEngine {

    private val appContext = context.applicationContext
    private val vpnManager = appContext.getSystemService(VpnManager::class.java)
    private val connectivity = appContext.getSystemService(ConnectivityManager::class.java)
    private val notifications = appContext.getSystemService(NotificationManager::class.java)
    private val prefs = appContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    private val vpnNetworks = mutableSetOf<Network>()
    private val _isUp = MutableStateFlow(false)
    override val isUp: StateFlow<Boolean> = _isUp.asStateFlow()

    /** `true` desde que la app pidió subir el túnel hasta que lo pidió bajar (sobrevive al proceso). */
    private var requested: Boolean
        get() = prefs.getBoolean(KEY_REQUESTED, false)
        set(value) = prefs.edit().putBoolean(KEY_REQUESTED, value).apply()

    init {
        // Sin NOT_VPN, la solicitud por defecto nunca devolvería redes VPN.
        val request = NetworkRequest.Builder()
            .addTransportType(NetworkCapabilities.TRANSPORT_VPN)
            .removeCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
            .build()
        connectivity.registerNetworkCallback(
            request,
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    synchronized(vpnNetworks) { vpnNetworks.add(network) }
                    publish()
                }

                override fun onLost(network: Network) {
                    synchronized(vpnNetworks) { vpnNetworks.remove(network) }
                    publish()
                }
            },
        )
        publish()
    }

    private fun computeUp(): Boolean =
        requested && synchronized(vpnNetworks) { vpnNetworks.isNotEmpty() }

    /** Actualiza [isUp] y deja la notificación acorde: aparece al subir y se retira al bajar. */
    private fun publish() {
        val up = computeUp()
        val changed = _isUp.value != up
        _isUp.value = up
        if (!changed) return
        if (up) showNotification() else notifications?.cancel(NOTIFICATION_ID)
    }

    private fun showNotification() {
        val stop = PendingIntent.getBroadcast(
            appContext,
            0,
            Intent(appContext, VpnStopReceiver::class.java).setPackage(appContext.packageName),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        try {
            notifications?.notify(NOTIFICATION_ID, VpnNotification.buildNotification(appContext, stop))
        } catch (exc: SecurityException) {
            Log.w(TAG, "sin permiso para mostrar la notificación: ${exc.message}")
        }
    }

    @Throws(Exception::class)
    override fun connect(rawConfig: String) {
        val profile = buildProfile(rawConfig)

        // null = el usuario ya aceptó antes; si no, devuelve el diálogo del sistema que hay que mostrar.
        val consent = vpnManager.provisionVpnProfile(profile)
        if (consent != null) throw VpnConsentRequired(consent)

        requested = true
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                vpnManager.startProvisionedVpnProfileSession()
            } else {
                @Suppress("DEPRECATION")
                vpnManager.startProvisionedVpnProfile()
            }
        } catch (exc: Exception) {
            requested = false
            throw exc
        }

        // La red VPN aparece solo cuando IKE termina. Si no llega, se corta y se avisa.
        val deadline = SystemClock.elapsedRealtime() + CONNECT_TIMEOUT_MS
        while (!computeUp()) {
            if (SystemClock.elapsedRealtime() > deadline) {
                runCatching { vpnManager.stopProvisionedVpnProfile() }
                requested = false
                publish()
                throw TunnelTimeout()
            }
            Thread.sleep(250)
        }
        publish()
    }

    @Throws(Exception::class)
    override fun disconnect() {
        requested = false
        vpnManager.stopProvisionedVpnProfile()
        // Espera breve a que el sistema retire la red para que el estado ya sea el real al volver.
        val deadline = SystemClock.elapsedRealtime() + DISCONNECT_WAIT_MS
        while (synchronized(vpnNetworks) { vpnNetworks.isNotEmpty() } && SystemClock.elapsedRealtime() < deadline) {
            Thread.sleep(100)
        }
        publish()
    }

    override fun isRunning(): Boolean = computeUp().also { publish() }

    /** El sistema no expone el tráfico de una VPN ajena a la app; la pantalla oculta el mosaico. */
    override fun traffic(): Pair<Long, Long>? = null

    private fun buildProfile(raw: String): Ikev2VpnProfile {
        try {
            val json = JSONObject(raw)
            val ca = CertificateFactory.getInstance("X.509")
                .generateCertificate(ByteArrayInputStream(json.getString("ca_pem").toByteArray())) as X509Certificate
            return Ikev2VpnProfile.Builder(json.getString("server"), json.getString("identity"))
                .setAuthUsernamePassword(json.getString("username"), json.getString("password"), ca)
                .setBypassable(false)
                .setMetered(false)
                .build()
        } catch (exc: JSONException) {
            throw IllegalStateException("config IKEv2 incompleta", exc)
        } catch (exc: CertificateException) {
            throw IllegalStateException("CA de IKEv2 no válida", exc)
        } catch (exc: IllegalArgumentException) {
            throw IllegalStateException("perfil IKEv2 no válido", exc)
        }
    }

    companion object {
        private const val TAG = "Ikev2Engine"
        private const val PREFS = "vpnmax_prefs"
        private const val KEY_REQUESTED = "ikev2_requested"
        private const val NOTIFICATION_ID = 1001
        private const val CONNECT_TIMEOUT_MS = 25_000L
        private const val DISCONNECT_WAIT_MS = 4_000L

        @Volatile
        private var instance: Ikev2Engine? = null

        /** Un solo motor por proceso, igual que [AwgEngine]: el estado sobrevive a la actividad. */
        fun get(context: Context): Ikev2Engine =
            instance ?: synchronized(this) {
                instance ?: Ikev2Engine(context).also { instance = it }
            }
    }
}
