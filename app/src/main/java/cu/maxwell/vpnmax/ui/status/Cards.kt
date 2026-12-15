package cu.maxwell.vpnmax.ui.status

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.network.PingQuality
import cu.maxwell.vpnmax.core.network.PingResult
import cu.maxwell.vpnmax.core.network.PingSnapshot
import cu.maxwell.vpnmax.core.network.ServerInfo
import cu.maxwell.vpnmax.core.util.Format
import cu.maxwell.vpnmax.core.util.PlanTime
import cu.maxwell.vpnmax.ui.components.ButtonTone
import cu.maxwell.vpnmax.ui.components.Chip
import cu.maxwell.vpnmax.ui.components.DataRing
import cu.maxwell.vpnmax.ui.components.Panel
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.components.Skeleton
import cu.maxwell.vpnmax.ui.components.Sparkline
import cu.maxwell.vpnmax.ui.components.StatusDot
import cu.maxwell.vpnmax.ui.components.qualityColor
import cu.maxwell.vpnmax.ui.components.qualityLabel
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono

private const val DAY = 86_400L

/** Entrada escalonada: la tarjeta aparece con un fundido y un leve deslizamiento. */
@Composable
fun Reveal(delayMillis: Int, content: @Composable () -> Unit) {
    val visible = remember { MutableTransitionState(false).apply { targetState = true } }
    AnimatedVisibility(
        visibleState = visible,
        enter = fadeIn(tween(420, delayMillis)) +
            slideInVertically(tween(420, delayMillis)) { it / 6 },
    ) {
        content()
    }
}

@Composable
fun SectionLabel(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        color = VpnMaxColors.Muted,
        fontSize = 11.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = 1.4.sp,
        modifier = modifier,
    )
}

// ----------------------------------------------------------------- servidor

/** Píldora "vpnmax.com · 142 ms": el servidor y cómo está, siempre a la vista. */
@Composable
fun ServerPill(ping: PingSnapshot, modifier: Modifier = Modifier) {
    val color = qualityColor(ping.quality)
    val shape = RoundedCornerShape(50)
    Row(
        modifier = modifier
            .clip(shape)
            .background(VpnMaxColors.Panel.copy(alpha = 0.9f))
            .border(1.dp, VpnMaxColors.Line, shape)
            .padding(start = 12.dp, end = 14.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        StatusDot(color)
        Text(
            text = ServerInfo.DISPLAY_NAME,
            color = VpnMaxColors.Text,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(start = 8.dp),
        )
        Text(text = "  ·  ", color = VpnMaxColors.Faint, fontSize = 13.sp)
        Text(
            text = shortPing(ping),
            color = color,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
        )
    }
}

internal fun shortPing(ping: PingSnapshot): String = when {
    ping.quality == PingQuality.Down ->
        if (ping.lastFailure == PingResult.NoNetwork) "sin red" else "sin respuesta"
    ping.typicalMs != null -> "${Format.ms(ping.typicalMs)} ms"
    else -> "midiendo…"
}

// ------------------------------------------------------------------ tráfico

@Composable
fun TrafficCard(downBps: Long, upBps: Long, sessionBytes: Long, modifier: Modifier = Modifier) {
    Panel(
        modifier = modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 20.dp, vertical = 14.dp),
    ) {
        Row(modifier = Modifier.fillMaxWidth()) {
            Metric("↓ BAJADA", Format.rate(downBps), Modifier.weight(1f))
            Metric("↑ SUBIDA", Format.rate(upBps), Modifier.weight(1f))
            Metric("SESIÓN", Format.bytes(sessionBytes), Modifier.weight(1f))
        }
    }
}

@Composable
private fun Metric(label: String, value: String, modifier: Modifier = Modifier, color: Color = VpnMaxColors.Text) {
    Column(modifier) {
        Text(
            text = label,
            color = VpnMaxColors.Muted,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.3.sp,
        )
        Text(
            text = value,
            color = color,
            fontSize = 15.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
}

// -------------------------------------------------------------------- datos

/**
 * Tarjeta de la cuenta. Todo lo que muestra sale del backend (`/me`):
 * datos restantes, usado y total, vencimiento y dispositivos. El vencimiento se
 * calcula con la hora del servidor, no con la del teléfono.
 */
@Composable
fun DataCard(
    ui: AccountUi,
    nowMillis: Long,
    ageSeconds: Long,
    connected: Boolean,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Panel(modifier.fillMaxWidth()) {
        when (ui) {
            AccountUi.Loading -> DataLoading()
            is AccountUi.Failed -> DataFailed(ui.message, onRetry)
            is AccountUi.Ready -> DataReady(ui, nowMillis, ageSeconds, connected)
        }
    }
}

@Composable
private fun DataLoading() {
    SectionLabel("DATOS RESTANTES")
    Spacer(Modifier.height(14.dp))
    Row(verticalAlignment = Alignment.CenterVertically) {
        Skeleton(Modifier.size(140.dp), shape = CircleShape)
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(start = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Skeleton(Modifier.size(width = 60.dp, height = 12.dp))
            Skeleton(Modifier.size(width = 96.dp, height = 18.dp))
            Skeleton(Modifier.size(width = 72.dp, height = 12.dp))
            Skeleton(Modifier.size(width = 84.dp, height = 18.dp))
        }
    }
}

@Composable
private fun DataFailed(message: String, onRetry: () -> Unit) {
    SectionLabel("DATOS RESTANTES")
    Spacer(Modifier.height(12.dp))
    Row(verticalAlignment = Alignment.CenterVertically) {
        StatusDot(VpnMaxColors.Coral)
        Text(
            text = message,
            color = VpnMaxColors.Text,
            fontSize = 14.sp,
            lineHeight = 20.sp,
            modifier = Modifier.padding(start = 10.dp),
        )
    }
    Spacer(Modifier.height(14.dp))
    SignalButton(text = "Reintentar", tone = ButtonTone.Ghost, onClick = onRetry)
}

@Composable
private fun DataReady(ui: AccountUi.Ready, nowMillis: Long, ageSeconds: Long, connected: Boolean) {
    val secondsLeft = ui.expiresAt?.let { (it.toEpochMilli() - nowMillis) / 1000L }
    val expired = secondsLeft != null && secondsLeft <= 0L
    val amount = ui.remainingGb?.let { Format.gb(it) }

    val ringColor = when {
        ui.unlimited -> VpnMaxColors.Signal
        !ui.hasPlan -> VpnMaxColors.Faint
        ui.outOfData || expired -> VpnMaxColors.Coral
        ui.fractionLeft <= 0.15f -> VpnMaxColors.Amber
        else -> VpnMaxColors.Signal
    }

    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SectionLabel(if (ui.unlimited) "TU PLAN" else "DATOS RESTANTES")
        Chip(
            text = (ui.plan ?: "Sin plan").uppercase(),
            color = if (ui.hasPlan) VpnMaxColors.Ice else VpnMaxColors.Faint,
        )
    }

    Spacer(Modifier.height(14.dp))

    Row(verticalAlignment = Alignment.CenterVertically) {
        DataRing(fraction = ui.fractionLeft, color = ringColor, diameter = 140.dp) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = when {
                        ui.unlimited -> "∞"
                        amount != null -> amount.value
                        else -> "—"
                    },
                    color = VpnMaxColors.Text,
                    fontSize = if (ui.unlimited) 44.sp else 30.sp,
                    fontWeight = FontWeight.Black,
                    fontFamily = VpnMaxMono,
                    letterSpacing = (-1).sp,
                )
                Text(
                    text = when {
                        ui.unlimited -> "ilimitado"
                        amount != null -> "${amount.unit} restantes"
                        else -> "sin plan"
                    },
                    color = VpnMaxColors.Muted,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }

        Column(
            modifier = Modifier
                .weight(1f)
                .padding(start = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            if (!ui.hasPlan) {
                Text(
                    text = "Sin plan activo",
                    color = VpnMaxColors.Text,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = "Pide a tu administrador que active uno.",
                    color = VpnMaxColors.Muted,
                    fontSize = 12.sp,
                    lineHeight = 17.sp,
                )
            } else {
                if (!ui.unlimited) {
                    val used = ui.usedGb?.let { Format.gb(it).toString() } ?: "—"
                    Stat("USADO", used, sub = ui.totalGb?.let { "de $it GB" })
                }
                if (ui.expiresAt == null) {
                    Stat("VENCE", "Nunca")
                } else {
                    val left = secondsLeft ?: 0L
                    Stat(
                        label = "VENCE",
                        value = PlanTime.countdown(left),
                        sub = if (expired) null else PlanTime.dateTime(ui.expiresAt),
                        color = when {
                            left <= DAY -> VpnMaxColors.Coral
                            left <= 3 * DAY -> VpnMaxColors.Amber
                            else -> VpnMaxColors.Text
                        },
                    )
                }
                Stat("DISPOSITIVOS", devicesText(ui))
            }
        }
    }

    Spacer(Modifier.height(16.dp))
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(VpnMaxColors.LineSoft),
    )
    Spacer(Modifier.height(12.dp))

    val soonExpiring = secondsLeft != null && secondsLeft in 1L..(3 * DAY)
    val (statusText, statusColor) = when {
        !ui.hasPlan -> "Sin plan activo" to VpnMaxColors.Faint
        expired -> "Plan vencido" to VpnMaxColors.Coral
        ui.outOfData -> "Sin datos disponibles" to VpnMaxColors.Coral
        !ui.unlimited && ui.fractionLeft <= 0.15f -> "Te quedan pocos datos" to VpnMaxColors.Amber
        soonExpiring -> "Vence pronto" to VpnMaxColors.Amber
        ui.unlimited -> "Plan ilimitado" to VpnMaxColors.Signal
        else -> "Cuenta al día" to VpnMaxColors.Signal
    }
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            StatusDot(statusColor, dotSize = 7.dp)
            Text(
                text = statusText,
                color = statusColor,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 8.dp),
            )
        }
        Text(
            text = "Actualizado ${Format.ago(ageSeconds)}",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
        )
    }
    if (connected) {
        Text(
            text = "Conectado: el consumo se suma en el servidor cada ~60 s.",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
            modifier = Modifier.padding(top = 6.dp),
        )
    }
}

/** "1 de 1": dispositivos en uso frente al máximo del plan. */
internal fun devicesText(ui: AccountUi.Ready): String = when {
    ui.devicesUsed != null && ui.maxDevices != null -> "${ui.devicesUsed} de ${ui.maxDevices}"
    ui.maxDevices != null -> "máx. ${ui.maxDevices}"
    ui.devicesUsed != null -> "${ui.devicesUsed}"
    else -> "—"
}

@Composable
private fun Stat(label: String, value: String, sub: String? = null, color: Color = VpnMaxColors.Text) {
    Column {
        Text(
            text = label,
            color = VpnMaxColors.Muted,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.3.sp,
        )
        Text(
            text = value,
            color = color,
            fontSize = 16.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 3.dp),
        )
        if (sub != null) {
            Text(
                text = sub,
                color = VpnMaxColors.Faint,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(top = 1.dp),
            )
        }
    }
}

// --------------------------------------------------------------------- ping

/** Latencia al servidor: cifra, gráfica de las últimas mediciones y estadística. */
@Composable
fun PingCard(ping: PingSnapshot, modifier: Modifier = Modifier) {
    val color = qualityColor(ping.quality)
    val down = ping.quality == PingQuality.Down

    Panel(
        modifier = modifier.fillMaxWidth(),
        borderColor = if (down) VpnMaxColors.Coral.copy(alpha = 0.45f) else VpnMaxColors.Line,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            SectionLabel("PING AL SERVIDOR")
            Chip(text = qualityLabel(ping.quality).uppercase(), color = color)
        }

        Spacer(Modifier.height(10.dp))

        Row(verticalAlignment = Alignment.Bottom) {
            val typical = ping.typicalMs
            Text(
                text = if (typical != null && !down) Format.ms(typical) else "—",
                color = VpnMaxColors.Text,
                fontSize = 40.sp,
                fontWeight = FontWeight.Black,
                fontFamily = VpnMaxMono,
                letterSpacing = (-1).sp,
            )
            Text(
                text = "ms",
                color = VpnMaxColors.Muted,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 8.dp, bottom = 8.dp),
            )
            Spacer(Modifier.weight(1f))
            Text(
                text = ServerInfo.DISPLAY_NAME,
                color = VpnMaxColors.Muted,
                fontSize = 12.sp,
                fontFamily = VpnMaxMono,
                modifier = Modifier.padding(bottom = 8.dp),
            )
        }

        if (down) {
            Text(
                text = downMessage(ping.lastFailure),
                color = VpnMaxColors.Coral,
                fontSize = 12.sp,
                lineHeight = 17.sp,
                modifier = Modifier.padding(top = 2.dp),
            )
        }

        Spacer(Modifier.height(8.dp))
        Sparkline(samples = ping.samples, color = color)
        Spacer(Modifier.height(12.dp))

        Row(modifier = Modifier.fillMaxWidth()) {
            Metric("MÍN", ping.minMs.msOrDash(), Modifier.weight(1f))
            Metric("PROM", ping.avgMs.msOrDash(), Modifier.weight(1f))
            Metric("JITTER", ping.jitterMs.msOrDash(), Modifier.weight(1f))
            Metric(
                label = "PÉRDIDA",
                value = ping.lossPercent?.let { "$it%" } ?: "—",
                modifier = Modifier.weight(1f),
                color = when {
                    (ping.lossPercent ?: 0) >= 20 -> VpnMaxColors.Coral
                    (ping.lossPercent ?: 0) >= 5 -> VpnMaxColors.Amber
                    else -> VpnMaxColors.Text
                },
            )
        }

        Text(
            text = "Latencia directa al servidor (saludo TCP), medida cada 2,5 s.",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
            modifier = Modifier.padding(top = 12.dp),
        )
    }
}

private fun Double?.msOrDash(): String = this?.let { "${Format.ms(it)} ms" } ?: "—"

private fun downMessage(failure: PingResult?): String = when (failure) {
    PingResult.NoNetwork -> "Tu dispositivo no tiene conexión a internet."
    PingResult.Refused -> "${ServerInfo.DISPLAY_NAME} rechazó la conexión."
    else -> "${ServerInfo.DISPLAY_NAME} no responde. Revisa tu conexión."
}

// -------------------------------------------------------------------- aviso

@Composable
fun NoticeBanner(notice: Notice, onDismiss: () -> Unit, modifier: Modifier = Modifier) {
    val color = when (notice.tone) {
        Tone.Error -> VpnMaxColors.Coral
        Tone.Warn -> VpnMaxColors.Amber
        Tone.Info -> VpnMaxColors.Ice
        Tone.Ok -> VpnMaxColors.Signal
    }
    val shape = RoundedCornerShape(16.dp)
    Row(
        verticalAlignment = Alignment.CenterVertically,
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(VpnMaxColors.PanelHi)
            .border(1.dp, color.copy(alpha = 0.45f), shape)
            .clickable { onDismiss() }
            .padding(horizontal = 16.dp, vertical = 12.dp),
    ) {
        StatusDot(color)
        Text(
            text = notice.text,
            color = VpnMaxColors.Text,
            fontSize = 13.sp,
            lineHeight = 18.sp,
            modifier = Modifier.padding(start = 12.dp),
        )
    }
}
