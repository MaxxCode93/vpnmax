package cu.maxwell.vpnmax.core.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import java.io.IOException
import java.net.ConnectException
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Ping al servidor.
 *
 * Android no deja enviar ICMP sin privilegios, así que la latencia se mide como
 * el tiempo del saludo TCP (SYN → SYN/ACK) contra el puerto HTTPS del servidor:
 * es 1 RTT de red puro, sin TLS ni HTTP de por medio. La API y el túnel viven en
 * el mismo servidor, de modo que es la latencia real hasta él.
 *
 * Importante: el socket se ata a la red FÍSICA (Wi-Fi/datos), no al túnel. Así la
 * cifra es la misma esté la VPN conectada o no, y no depende de cómo enrute el
 * servidor el tráfico que le llega por dentro del túnel.
 */
sealed interface PingResult {
    /** El servidor respondió en [millis] milisegundos. */
    data class Reply(val millis: Double) : PingResult

    /** Sin respuesta dentro del tiempo máximo. */
    data object Timeout : PingResult

    /** El servidor está, pero rechazó la conexión. */
    data object Refused : PingResult

    /** El dispositivo no tiene salida a internet (no cuenta como pérdida del servidor). */
    data object NoNetwork : PingResult

    /** Cualquier otro fallo de red. */
    data object Failed : PingResult
}

enum class PingQuality { Measuring, Excellent, Good, Fair, Poor, Down }

/** Umbrales de calidad en un solo sitio, para poder afinarlos. */
object PingThresholds {
    const val EXCELLENT_MS = 90.0
    const val GOOD_MS = 180.0
    const val FAIR_MS = 320.0

    /** Pérdida (%) a partir de la cual la calidad baja a "Regular" / "Mala". */
    const val LOSS_FAIR = 5
    const val LOSS_POOR = 20

    /** Fallos seguidos para dar el servidor por caído. */
    const val DOWN_AFTER = 3
}

/** Foto inmutable de las mediciones, lista para pintar. */
data class PingSnapshot(
    /** Nº de muestras tomadas: cambia con cada una y sirve para animar el pulso. */
    val sequence: Int = 0,
    /** Más antigua primero; `null` = sin respuesta. */
    val samples: List<Double?> = emptyList(),
    val latestMs: Double? = null,
    /** Mediana de las últimas respuestas: cifra principal, resistente a picos sueltos. */
    val typicalMs: Double? = null,
    val minMs: Double? = null,
    val avgMs: Double? = null,
    val maxMs: Double? = null,
    val jitterMs: Double? = null,
    val lossPercent: Int? = null,
    val quality: PingQuality = PingQuality.Measuring,
    /** Motivo del último fallo, si la última muestra no respondió. */
    val lastFailure: PingResult? = null,
) {
    /** ¿La última muestra respondió? */
    val lastReplied: Boolean get() = lastFailure == null && sequence > 0
}

/** Ventana deslizante de muestras y su estadística. Hilo único: no es thread-safe. */
class PingWindow(
    private val capacity: Int = 40,
    private val statsWindow: Int = 20,
) {
    private val samples = ArrayDeque<Double?>()
    private var sequence = 0
    private var consecutiveFailures = 0
    private var lastFailure: PingResult? = null

    /** Descarta las muestras (por ejemplo tras estar en segundo plano). */
    fun clear() {
        samples.clear()
        consecutiveFailures = 0
        lastFailure = null
    }

    fun record(result: PingResult) {
        when (result) {
            is PingResult.Reply -> {
                add(result.millis)
                consecutiveFailures = 0
                lastFailure = null
            }
            PingResult.NoNetwork -> {
                // Sin red en el teléfono: no es culpa del servidor, no se anota como pérdida.
                consecutiveFailures++
                lastFailure = result
            }
            else -> {
                add(null)
                consecutiveFailures++
                lastFailure = result
            }
        }
        sequence++
    }

    fun snapshot(): PingSnapshot {
        val all = samples.toList()
        val recent = all.takeLast(statsWindow)
        val replies = recent.filterNotNull()

        val loss = if (recent.size >= 3) {
            ((recent.size - replies.size) * 100.0 / recent.size).roundToInt()
        } else {
            null
        }
        val typical = median(all.filterNotNull().takeLast(5))
        val jitter = if (replies.size >= 2) {
            replies.zipWithNext { a, b -> abs(b - a) }.average()
        } else {
            null
        }

        val quality = when {
            sequence == 0 -> PingQuality.Measuring
            consecutiveFailures >= PingThresholds.DOWN_AFTER -> PingQuality.Down
            typical == null -> PingQuality.Measuring
            else -> qualityFor(typical, loss ?: 0)
        }

        return PingSnapshot(
            sequence = sequence,
            samples = all,
            latestMs = all.lastOrNull(),
            typicalMs = typical,
            minMs = replies.minOrNull(),
            avgMs = if (replies.isEmpty()) null else replies.average(),
            maxMs = replies.maxOrNull(),
            jitterMs = jitter,
            lossPercent = loss,
            quality = quality,
            lastFailure = lastFailure,
        )
    }

    private fun add(value: Double?) {
        samples.addLast(value)
        while (samples.size > capacity) samples.removeFirst()
    }

    private fun median(values: List<Double>): Double? {
        if (values.isEmpty()) return null
        val sorted = values.sorted()
        val mid = sorted.size / 2
        return if (sorted.size % 2 == 1) sorted[mid] else (sorted[mid - 1] + sorted[mid]) / 2.0
    }

    private fun qualityFor(ms: Double, lossPercent: Int): PingQuality {
        val byLatency = when {
            ms <= PingThresholds.EXCELLENT_MS -> PingQuality.Excellent
            ms <= PingThresholds.GOOD_MS -> PingQuality.Good
            ms <= PingThresholds.FAIR_MS -> PingQuality.Fair
            else -> PingQuality.Poor
        }
        val byLoss = when {
            lossPercent >= PingThresholds.LOSS_POOR -> PingQuality.Poor
            lossPercent >= PingThresholds.LOSS_FAIR -> PingQuality.Fair
            else -> PingQuality.Excellent
        }
        // La peor de las dos manda (el orden del enum va de mejor a peor).
        return if (byLatency.ordinal >= byLoss.ordinal) byLatency else byLoss
    }
}

/** Una medición: un saludo TCP cronometrado contra el servidor. */
class TcpPing(
    context: Context,
    private val host: String = ServerInfo.apiHost,
    private val port: Int = ServerInfo.apiPort,
    private val timeoutMs: Int = 2500,
) {
    private val manager = context.applicationContext.getSystemService(ConnectivityManager::class.java)

    /** Bloquea hasta [timeoutMs]: llamar fuera del hilo principal. */
    fun probe(): PingResult {
        val network = physicalNetwork()
        if (network == null && !hasAnyInternet()) return PingResult.NoNetwork

        val socket = Socket()
        return try {
            // Si no se puede atar a la red física se mide por la ruta por defecto.
            if (network != null) {
                try {
                    network.bindSocket(socket)
                } catch (e: IOException) {
                    // se sigue por la ruta por defecto
                }
            }
            socket.tcpNoDelay = true
            val start = System.nanoTime()
            socket.connect(InetSocketAddress(host, port), timeoutMs)
            PingResult.Reply((System.nanoTime() - start) / 1_000_000.0)
        } catch (e: SocketTimeoutException) {
            PingResult.Timeout
        } catch (e: ConnectException) {
            val text = e.message.orEmpty().lowercase()
            when {
                "refused" in text -> PingResult.Refused
                "timed out" in text || "etimedout" in text -> PingResult.Timeout
                else -> PingResult.Failed
            }
        } catch (e: IOException) {
            PingResult.Failed
        } finally {
            try {
                socket.close()
            } catch (e: IOException) {
                // nada que hacer
            }
        }
    }

    /** La mejor red física (con internet y sin VPN): validada primero, luego Wi-Fi/Ethernet. */
    @Suppress("DEPRECATION")
    private fun physicalNetwork(): Network? {
        val cm = manager ?: return null
        return try {
            cm.allNetworks
                .mapNotNull { n -> cm.getNetworkCapabilities(n)?.let { caps -> n to caps } }
                .filter { (_, caps) ->
                    caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                        !caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN)
                }
                .sortedWith(
                    compareByDescending<Pair<Network, NetworkCapabilities>> {
                        it.second.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
                    }.thenByDescending {
                        it.second.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                            it.second.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
                    },
                )
                .firstOrNull()
                ?.first
        } catch (e: SecurityException) {
            null
        }
    }

    private fun hasAnyInternet(): Boolean {
        val cm = manager ?: return true
        return try {
            val active = cm.activeNetwork ?: return false
            cm.getNetworkCapabilities(active)
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) == true
        } catch (e: SecurityException) {
            true
        }
    }
}
