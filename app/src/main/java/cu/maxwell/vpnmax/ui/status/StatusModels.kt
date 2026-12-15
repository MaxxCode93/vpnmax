package cu.maxwell.vpnmax.ui.status

import cu.maxwell.vpnmax.core.network.Account
import cu.maxwell.vpnmax.core.network.Purchase
import cu.maxwell.vpnmax.core.util.PlanTime
import java.time.Instant

/** Estado de la tarjeta de cuenta: cargando, con error o con datos reales del backend. */
sealed interface AccountUi {
    data object Loading : AccountUi

    data class Failed(val message: String) : AccountUi

    data class Ready(
        val email: String,
        val plan: String?,
        val unlimited: Boolean,
        val remainingGb: Double?,
        val usedGb: Double?,
        val totalGb: Int?,
        val expiresAt: Instant?,
        val devicesUsed: Int?,
        val maxDevices: Int?,
        /** `SystemClock.elapsedRealtime()` en el momento de recibirlo. */
        val fetchedAt: Long,
        /** Solicitud de compra esperando a un administrador, si la hay. */
        val pendingPurchase: Purchase? = null,
    ) : AccountUi {
        val hasPlan: Boolean get() = unlimited || plan != null

        /**
         * Nombre del plan para mostrar. En una cuenta ilimitada el backend sigue enviando el
         * nombre del plan original (p. ej. "1 GB mensual"), que sería engañoso: se muestra
         * solo "Ilimitado".
         */
        val planLabel: String get() = if (unlimited) "Ilimitado" else plan ?: "Sin plan"

        /** Parte de los datos que QUEDA (0..1). */
        val fractionLeft: Float
            get() = when {
                unlimited -> 1f
                remainingGb == null || totalGb == null || totalGb <= 0 -> 0f
                else -> (remainingGb / totalGb).toFloat().coerceIn(0f, 1f)
            }

        val outOfData: Boolean get() = !unlimited && hasPlan && (remainingGb ?: 0.0) <= 0.0
    }
}

fun Account.toUi(fetchedAt: Long): AccountUi.Ready = AccountUi.Ready(
    email = email,
    plan = plan,
    unlimited = unlimited,
    remainingGb = remainingGb,
    usedGb = usedGb,
    totalGb = trafficGb,
    expiresAt = PlanTime.parse(expiresAt),
    devicesUsed = devicesUsed,
    maxDevices = maxDevices,
    fetchedAt = fetchedAt,
    pendingPurchase = pendingPurchase,
)

enum class Tone { Error, Warn, Info, Ok }

/** Aviso temporal sobre la pantalla (se retira solo a los 5 s). */
data class Notice(val text: String, val tone: Tone = Tone.Error)
