package cu.maxwell.vpnmax.ui.status

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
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
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.network.PingQuality
import cu.maxwell.vpnmax.core.network.PingSnapshot
import cu.maxwell.vpnmax.core.util.Amount
import cu.maxwell.vpnmax.core.util.Format
import cu.maxwell.vpnmax.core.util.PlanTime
import cu.maxwell.vpnmax.ui.components.DataRing
import cu.maxwell.vpnmax.ui.components.Panel
import cu.maxwell.vpnmax.ui.components.Skeleton
import cu.maxwell.vpnmax.ui.components.Sparkline
import cu.maxwell.vpnmax.ui.components.StatusDot
import cu.maxwell.vpnmax.ui.components.qualityColor
import cu.maxwell.vpnmax.ui.components.qualityLabel
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono

/*
 * Versiones compactas de las tarjetas para que la pantalla principal quepa entera
 * sin scroll: la cuenta ocupa ~110 dp y el ping y el enlace comparten otros ~100 dp.
 */

private const val DAY = 86_400L
private val TilePadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp)

@Composable
fun CompactDataCard(
    ui: AccountUi,
    nowMillis: Long,
    ageSeconds: Long,
    connected: Boolean,
    onRetry: () -> Unit,
    onBuy: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Panel(modifier.fillMaxWidth(), contentPadding = TilePadding) {
        when (ui) {
            AccountUi.Loading -> {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Skeleton(Modifier.size(84.dp), shape = CircleShape)
                    Column(
                        modifier = Modifier.weight(1f).padding(start = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        Skeleton(Modifier.size(width = 90.dp, height = 12.dp))
                        Skeleton(Modifier.size(width = 150.dp, height = 18.dp))
                        Skeleton(Modifier.size(width = 110.dp, height = 12.dp))
                    }
                }
            }
            is AccountUi.Failed -> {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    StatusDot(VpnMaxColors.Coral)
                    Text(
                        text = ui.message,
                        color = VpnMaxColors.Text,
                        fontSize = 13.sp,
                        lineHeight = 18.sp,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f).padding(horizontal = 10.dp),
                    )
                    TextAction("REINTENTAR", VpnMaxColors.Signal, onRetry)
                }
            }
            is AccountUi.Ready -> CompactReady(ui, nowMillis, ageSeconds, connected, onBuy)
        }
    }
}

@Composable
private fun CompactReady(
    ui: AccountUi.Ready,
    nowMillis: Long,
    ageSeconds: Long,
    connected: Boolean,
    onBuy: () -> Unit,
) {
    val secondsLeft = ui.expiresAt?.let { (it.toEpochMilli() - nowMillis) / 1000L }
    val expired = secondsLeft != null && secondsLeft <= 0L
    val amount = ui.remainingGb?.let { Format.gb(it) }
    val soon = secondsLeft != null && secondsLeft in 1L..(3 * DAY)

    val ringColor = when {
        ui.unlimited -> VpnMaxColors.Signal
        !ui.hasPlan -> VpnMaxColors.Faint
        ui.outOfData || expired -> VpnMaxColors.Coral
        ui.fractionLeft <= 0.15f -> VpnMaxColors.Amber
        else -> VpnMaxColors.Signal
    }
    val (statusText, statusColor) = when {
        expired -> "Plan vencido" to VpnMaxColors.Coral
        ui.outOfData -> "Sin datos disponibles" to VpnMaxColors.Coral
        !ui.unlimited && ui.fractionLeft <= 0.15f -> "Te quedan pocos datos" to VpnMaxColors.Amber
        soon -> "Vence pronto" to VpnMaxColors.Amber
        ui.unlimited -> "Plan ilimitado" to VpnMaxColors.Signal
        else -> "Cuenta al día" to VpnMaxColors.Signal
    }
    // Un plan ilimitado no se renueva ni se agota: nunca se ofrece renovar.
    val needsMore = !ui.unlimited && (expired || ui.outOfData || soon || ui.fractionLeft <= 0.15f)

    Row(verticalAlignment = Alignment.CenterVertically) {
        DataRing(fraction = ui.fractionLeft, color = ringColor, diameter = 88.dp) {
            if (ui.unlimited) {
                Text(
                    text = "∞",
                    color = VpnMaxColors.Signal,
                    fontSize = 40.sp,
                    fontWeight = FontWeight.Black,
                    fontFamily = VpnMaxMono,
                )
            } else {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = amount?.value ?: "—",
                        color = VpnMaxColors.Text,
                        fontSize = 21.sp,
                        fontWeight = FontWeight.Black,
                        fontFamily = VpnMaxMono,
                        letterSpacing = (-0.5).sp,
                    )
                    Text(
                        text = amount?.unit ?: "",
                        color = VpnMaxColors.Muted,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
        }

        Column(modifier = Modifier.weight(1f).padding(start = 14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                SectionLabel(if (ui.unlimited) "TU PLAN" else "DATOS RESTANTES")
                Text(
                    text = ui.planLabel.uppercase(),
                    color = VpnMaxColors.Ice,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 1.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 8.dp),
                )
            }
            Spacer(Modifier.height(8.dp))
            Row(modifier = Modifier.fillMaxWidth()) {
                MiniStat(
                    "USADO",
                    ui.usedGb?.let { Format.gb(it).toString() } ?: "—",
                    Modifier.weight(1f),
                )
                // Sin vencimiento en un plan ilimitado: no hay nada que contar.
                if (!ui.unlimited) {
                    MiniStat(
                        "VENCE",
                        when {
                            ui.expiresAt == null -> "Nunca"
                            else -> PlanTime.countdown(secondsLeft ?: 0L)
                        },
                        Modifier.weight(1f),
                        color = when {
                            secondsLeft == null -> VpnMaxColors.Text
                            secondsLeft <= DAY -> VpnMaxColors.Coral
                            secondsLeft <= 3 * DAY -> VpnMaxColors.Amber
                            else -> VpnMaxColors.Text
                        },
                    )
                }
                MiniStat("DISPOS.", devicesText(ui), Modifier.weight(1f))
            }
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                    StatusDot(statusColor, dotSize = 6.dp)
                    Text(
                        text = statusText,
                        color = statusColor,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                }
                if (needsMore) {
                    TextAction("RENOVAR", VpnMaxColors.Signal, onBuy)
                } else {
                    Text(
                        text = if (connected) "en vivo" else Format.ago(ageSeconds),
                        color = VpnMaxColors.Faint,
                        fontSize = 10.sp,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
private fun MiniStat(label: String, value: String, modifier: Modifier, color: Color = VpnMaxColors.Text) {
    Column(modifier) {
        Text(
            text = label,
            color = VpnMaxColors.Muted,
            fontSize = 9.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.1.sp,
        )
        Text(
            text = value,
            color = color,
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}

@Composable
fun TextAction(text: String, color: Color, onClick: () -> Unit, modifier: Modifier = Modifier) {
    Text(
        text = text,
        color = color,
        fontSize = 11.sp,
        fontWeight = FontWeight.Black,
        letterSpacing = 1.1.sp,
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 6.dp, vertical = 4.dp),
    )
}

/** Mosaico de ping: cifra, gráfica corta y pérdida/jitter. */
@Composable
fun PingTile(ping: PingSnapshot, modifier: Modifier = Modifier) {
    val color = qualityColor(ping.quality)
    val down = ping.quality == PingQuality.Down
    Panel(
        modifier = modifier,
        contentPadding = TilePadding,
        borderColor = if (down) VpnMaxColors.Coral.copy(alpha = 0.45f) else VpnMaxColors.Line,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            SectionLabel("PING")
            Text(
                text = qualityLabel(ping.quality).uppercase(),
                color = color,
                fontSize = 9.sp,
                fontWeight = FontWeight.Black,
                letterSpacing = 1.sp,
                maxLines = 1,
            )
        }
        Row(verticalAlignment = Alignment.Bottom, modifier = Modifier.padding(top = 4.dp)) {
            val typical = ping.typicalMs
            Text(
                text = if (typical != null && !down) Format.ms(typical) else "—",
                color = VpnMaxColors.Text,
                fontSize = 26.sp,
                fontWeight = FontWeight.Black,
                fontFamily = VpnMaxMono,
                letterSpacing = (-0.5).sp,
            )
            Text(
                text = "ms",
                color = VpnMaxColors.Muted,
                fontSize = 12.sp,
                modifier = Modifier.padding(start = 4.dp, bottom = 4.dp),
            )
        }
        Sparkline(samples = ping.samples, color = color, modifier = Modifier.height(24.dp), slots = 20)
        Text(
            text = if (down) {
                "sin respuesta"
            } else {
                "pérd. ${ping.lossPercent ?: 0}% · jit. ${ping.jitterMs?.let { Format.ms(it) } ?: "—"} ms"
            },
            color = if (down) VpnMaxColors.Coral else VpnMaxColors.Faint,
            fontSize = 10.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
}

/**
 * Mosaico de tráfico en vivo (solo con el túnel arriba): bajada y subida con cifra grande,
 * gráfica de los últimos segundos y total de la sesión. Mide lo mismo que el mosaico de ping
 * para que los dos queden de la misma altura.
 */
@Composable
fun TrafficTile(
    downBps: Long,
    upBps: Long,
    sessionBytes: Long,
    history: List<Pair<Long, Long>>,
    modifier: Modifier = Modifier,
) {
    Panel(modifier = modifier, contentPadding = TilePadding) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            SectionLabel("TRÁFICO")
            LiveBadge()
        }
        Row(modifier = Modifier.fillMaxWidth().padding(top = 6.dp)) {
            RateColumn("↓", Format.rateAmount(downBps), VpnMaxColors.Signal, Modifier.weight(1f))
            RateColumn("↑", Format.rateAmount(upBps), VpnMaxColors.Ice, Modifier.weight(1f))
        }
        TrafficChart(
            history = history,
            modifier = Modifier
                .fillMaxWidth()
                .height(24.dp)
                .padding(top = 4.dp),
        )
        Text(
            text = "Sesión · ${Format.bytes(sessionBytes)}",
            color = VpnMaxColors.Faint,
            fontSize = 10.sp,
            fontFamily = VpnMaxMono,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
}

/** "EN VIVO" con un punto que respira. */
@Composable
private fun LiveBadge() {
    val transition = rememberInfiniteTransition(label = "live")
    val alpha by transition.animateFloat(
        initialValue = 0.35f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse),
        label = "live-alpha",
    )
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(6.dp)
                .alpha(alpha)
                .background(VpnMaxColors.Signal, CircleShape),
        )
        Text(
            text = "EN VIVO",
            color = VpnMaxColors.Signal,
            fontSize = 9.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = 1.sp,
            maxLines = 1,
            modifier = Modifier.padding(start = 5.dp),
        )
    }
}

@Composable
private fun RateColumn(arrow: String, amount: Amount, color: Color, modifier: Modifier) {
    Column(modifier) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(text = arrow, color = color, fontSize = 15.sp, fontWeight = FontWeight.Black)
            Text(
                text = amount.value,
                color = VpnMaxColors.Text,
                fontSize = 19.sp,
                fontWeight = FontWeight.Black,
                fontFamily = VpnMaxMono,
                letterSpacing = (-0.5).sp,
                maxLines = 1,
                modifier = Modifier.padding(start = 3.dp),
            )
        }
        Text(
            text = amount.unit,
            color = VpnMaxColors.Muted,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(start = 18.dp),
        )
    }
}

/**
 * Gráfica doble de los últimos segundos: bajada en lima (con relleno) y subida en hielo.
 * Comparten escala, que se adapta al pico reciente (mínimo 64 KB/s para que el ruido
 * de fondo no parezca una cima).
 */
@Composable
private fun TrafficChart(history: List<Pair<Long, Long>>, modifier: Modifier = Modifier) {
    Canvas(modifier) {
        val slots = TRAFFIC_SLOTS
        val data = history.takeLast(slots)
        val stepX = size.width / (slots - 1)
        val offset = slots - data.size
        val peak = maxOf(
            64L * 1024L,
            (data.maxOfOrNull { maxOf(it.first, it.second) } ?: 0L),
        ) * 1.15f
        val base = size.height - 1.dp.toPx()
        val top = 2.dp.toPx()

        fun px(i: Int) = (offset + i) * stepX
        fun py(v: Long) = base - (base - top) * (v / peak).coerceIn(0f, 1f)

        // Línea base.
        drawLine(
            color = VpnMaxColors.Line.copy(alpha = 0.7f),
            start = Offset(0f, base),
            end = Offset(size.width, base),
            strokeWidth = 1.dp.toPx(),
        )
        if (data.size < 2) return@Canvas

        val down = Path()
        val fill = Path()
        val up = Path()
        data.forEachIndexed { i, (d, u) ->
            val x = px(i)
            if (i == 0) {
                down.moveTo(x, py(d))
                up.moveTo(x, py(u))
                fill.moveTo(x, base)
                fill.lineTo(x, py(d))
            } else {
                down.lineTo(x, py(d))
                up.lineTo(x, py(u))
                fill.lineTo(x, py(d))
            }
        }
        fill.lineTo(px(data.lastIndex), base)
        fill.close()

        drawPath(
            path = fill,
            brush = Brush.verticalGradient(
                colors = listOf(VpnMaxColors.Signal.copy(alpha = 0.28f), Color.Transparent),
                startY = top,
                endY = base,
            ),
        )
        drawPath(
            path = up,
            color = VpnMaxColors.Ice.copy(alpha = 0.9f),
            style = Stroke(width = 1.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        drawPath(
            path = down,
            color = VpnMaxColors.Signal,
            style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
        // Punto vivo en la bajada actual.
        val last = data.last()
        drawCircle(VpnMaxColors.Signal, radius = 3.dp.toPx(), center = Offset(px(data.lastIndex), py(last.first)))
    }
}

/** Muestras (1 por segundo) que dibuja la gráfica de tráfico. */
const val TRAFFIC_SLOTS = 30

/** Franja fina: hay una solicitud de compra esperando a un administrador. */
@Composable
fun PendingStrip(plan: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(14.dp)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(VpnMaxColors.Amber.copy(alpha = 0.10f))
            .border(1.dp, VpnMaxColors.Amber.copy(alpha = 0.4f), shape)
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 9.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        StatusDot(VpnMaxColors.Amber, dotSize = 7.dp)
        Text(
            text = "Solicitud pendiente · $plan",
            color = VpnMaxColors.Text,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f).padding(start = 10.dp),
        )
        Text(text = "VER", color = VpnMaxColors.Amber, fontSize = 11.sp, fontWeight = FontWeight.Black)
    }
}
