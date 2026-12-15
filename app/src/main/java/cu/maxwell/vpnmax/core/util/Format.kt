package cu.maxwell.vpnmax.core.util

import java.time.Instant
import java.time.OffsetDateTime
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Cantidad con su unidad ("1.25", "GB"), para poder pintar cifra y unidad por separado. */
data class Amount(val value: String, val unit: String) {
    override fun toString(): String = "$value $unit"
}

object Format {

    /**
     * GB que devuelve el backend → texto legible. Por debajo de 1 GB se pasa a MB
     * (1 GB = 1024 MB, igual que el backend), que es lo que la gente entiende.
     */
    fun gb(value: Double): Amount {
        val mb = value * 1024.0
        return when {
            value >= 100.0 -> Amount("%.0f".format(value), "GB")
            value >= 10.0 -> Amount("%.1f".format(value), "GB")
            value >= 0.9995 -> Amount("%.2f".format(value), "GB")
            mb >= 1.0 -> Amount("%.0f".format(mb), "MB")
            value > 0.0 -> Amount("<1", "MB")
            else -> Amount("0", "GB")
        }
    }

    fun bytes(bytes: Long): String {
        val kb = 1024.0
        val mb = kb * 1024.0
        val gb = mb * 1024.0
        return when {
            bytes >= gb -> "%.2f GB".format(bytes / gb)
            bytes >= mb -> "%.1f MB".format(bytes / mb)
            bytes >= kb -> "%.0f KB".format(bytes / kb)
            else -> "$bytes B"
        }
    }

    fun rate(bytesPerSecond: Long): String = bytes(bytesPerSecond) + "/s"

    /** Velocidad con cifra y unidad por separado ("1.2", "MB/s"), para pintarlas con distinto tamaño. */
    fun rateAmount(bytesPerSecond: Long): Amount {
        val kb = 1024.0
        val mb = kb * 1024.0
        val gb = mb * 1024.0
        return when {
            bytesPerSecond >= gb -> Amount("%.2f".format(bytesPerSecond / gb), "GB/s")
            bytesPerSecond >= mb -> Amount("%.1f".format(bytesPerSecond / mb), "MB/s")
            bytesPerSecond >= kb -> Amount("%.0f".format(bytesPerSecond / kb), "KB/s")
            else -> Amount("$bytesPerSecond", "B/s")
        }
    }

    fun elapsed(seconds: Long): String {
        val h = seconds / 3600
        val m = (seconds % 3600) / 60
        val s = seconds % 60
        return "%02d:%02d:%02d".format(h, m, s)
    }

    /** Milisegundos de latencia: enteros, o con un decimal por debajo de 10. */
    fun ms(value: Double): String =
        if (value < 10.0) "%.1f".format(value) else "%.0f".format(value)

    /** "hace 12 s", "hace 3 min". */
    fun ago(seconds: Long): String = when {
        seconds < 5 -> "ahora mismo"
        seconds < 60 -> "hace $seconds s"
        seconds < 3600 -> "hace ${seconds / 60} min"
        else -> "hace ${seconds / 3600} h"
    }
}

/** Vencimientos: se calculan contra la hora del servidor y en la zona del usuario. */
object PlanTime {

    /**
     * El backend manda UTC. Se acepta con zona explícita ("…Z") y también sin ella
     * (backends anteriores, que la omitían): sin zona se interpreta como UTC.
     */
    fun parse(value: String?): Instant? {
        if (value.isNullOrBlank()) return null
        return runCatching { OffsetDateTime.parse(value).toInstant() }
            .recoverCatching { LocalDateTime.parse(value).toInstant(ZoneOffset.UTC) }
            .getOrNull()
    }

    /** "2 d 5 h", "5 h 10 min", "40 min", "12 días"… */
    fun countdown(secondsLeft: Long): String {
        val d = secondsLeft / 86_400
        val h = (secondsLeft % 86_400) / 3600
        val m = (secondsLeft % 3600) / 60
        return when {
            secondsLeft <= 0 -> "Vencido"
            secondsLeft < 60 -> "< 1 min"
            secondsLeft < 3600 -> "$m min"
            secondsLeft < 86_400 -> if (m == 0L) "$h h" else "$h h $m min"
            secondsLeft < 3 * 86_400 -> "$d d $h h"
            else -> "$d días"
        }
    }

    /** "17 dic · 23:04" en la zona horaria del teléfono. */
    fun dateTime(instant: Instant): String =
        DateTimeFormatter.ofPattern("d MMM · HH:mm", Locale.getDefault())
            .withZone(ZoneId.systemDefault())
            .format(instant)
}
