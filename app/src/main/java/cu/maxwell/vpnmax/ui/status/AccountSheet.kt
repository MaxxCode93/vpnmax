package cu.maxwell.vpnmax.ui.status

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.util.Format
import cu.maxwell.vpnmax.core.util.PlanTime
import cu.maxwell.vpnmax.ui.components.ButtonTone
import cu.maxwell.vpnmax.ui.components.Chip
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.components.StatusDot
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono

private const val DAY = 86_400L

/**
 * Hoja inferior con el detalle de la cuenta. Los datos salen de `/me`.
 *
 * Estructura: identidad (avatar, correo, plan) → consumo de datos con barra →
 * mosaicos de vencimiento y dispositivos → estado → acciones.
 */
@Composable
fun AccountSheet(
    email: String?,
    ui: AccountUi,
    nowMillis: Long,
    confirmLogout: Boolean,
    onBuy: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val ready = ui as? AccountUi.Ready
    val shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(VpnMaxColors.Panel)
            .border(1.dp, VpnMaxColors.Line, shape)
            // Evita que un toque en la hoja llegue al fondo y la cierre.
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) {}
            .navigationBarsPadding()
            .padding(horizontal = 20.dp)
            .padding(top = 12.dp, bottom = 16.dp),
    ) {
        Box(
            modifier = Modifier
                .align(Alignment.CenterHorizontally)
                .size(width = 40.dp, height = 4.dp)
                .clip(CircleShape)
                .background(VpnMaxColors.Line),
        )
        Spacer(Modifier.height(16.dp))

        Identity(email = email, ready = ready)
        Spacer(Modifier.height(16.dp))

        when {
            ready == null -> Unavailable(loading = ui is AccountUi.Loading)
            !ready.hasPlan -> NoPlan()
            else -> {
                val secondsLeft = ready.expiresAt?.let { (it.toEpochMilli() - nowMillis) / 1000L }
                UsageBlock(ready)
                Spacer(Modifier.height(10.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(IntrinsicSize.Min),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (ready.unlimited) {
                        UsedTile(ready, Modifier.weight(1f).fillMaxHeight())
                    } else {
                        ExpiryTile(ready, secondsLeft, Modifier.weight(1f).fillMaxHeight())
                    }
                    DevicesTile(ready, Modifier.weight(1f).fillMaxHeight())
                }
                Spacer(Modifier.height(12.dp))
                StatusLine(ready, secondsLeft)
            }
        }

        Spacer(Modifier.height(16.dp))
        // Un plan ilimitado no se renueva ni se recarga: el botón no existe.
        if (ready?.unlimited != true) {
            SignalButton(
                text = if (ready?.hasPlan == true) "Renovar o recargar plan" else "Elegir un plan",
                onClick = onBuy,
            )
            Spacer(Modifier.height(8.dp))
        }
        SignalButton(
            text = if (confirmLogout) "Toca otra vez para cerrar sesión" else "Cerrar sesión",
            tone = ButtonTone.Coral,
            onClick = onLogout,
        )
    }
}

// ---------------------------------------------------------------- identidad

@Composable
private fun Identity(email: String?, ready: AccountUi.Ready?) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(
            modifier = Modifier
                .size(52.dp)
                .clip(CircleShape)
                .background(VpnMaxColors.Signal.copy(alpha = 0.12f))
                .border(1.dp, VpnMaxColors.Signal.copy(alpha = 0.4f), CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = email?.firstOrNull()?.uppercaseChar()?.toString() ?: "·",
                color = VpnMaxColors.Signal,
                fontSize = 20.sp,
                fontWeight = FontWeight.Black,
            )
        }
        Column(
            modifier = Modifier
                .weight(1f)
                .padding(start = 14.dp),
        ) {
            Text(
                text = email ?: "Cargando cuenta…",
                color = VpnMaxColors.Text,
                fontSize = 16.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = "Tu cuenta",
                color = VpnMaxColors.Muted,
                fontSize = 12.sp,
                modifier = Modifier.padding(top = 2.dp),
            )
        }
        if (ready != null) {
            Chip(
                text = ready.planLabel.uppercase(),
                color = if (ready.hasPlan) VpnMaxColors.Ice else VpnMaxColors.Faint,
                modifier = Modifier.padding(start = 8.dp),
            )
        }
    }
}

// ------------------------------------------------------------------- consumo

@Composable
private fun UsageBlock(ui: AccountUi.Ready) {
    val remaining = ui.remainingGb?.let { Format.gb(it) }
    val barColor = when {
        ui.unlimited -> VpnMaxColors.Signal
        ui.outOfData -> VpnMaxColors.Coral
        ui.fractionLeft <= 0.15f -> VpnMaxColors.Amber
        else -> VpnMaxColors.Signal
    }

    SheetCard {
        Text(
            text = if (ui.unlimited) "DATOS" else "DATOS RESTANTES",
            color = VpnMaxColors.Muted,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.3.sp,
        )
        Row(
            modifier = Modifier.padding(top = 6.dp),
            verticalAlignment = Alignment.Bottom,
        ) {
            Text(
                text = when {
                    ui.unlimited -> "∞"
                    remaining != null -> remaining.value
                    else -> "—"
                },
                color = VpnMaxColors.Text,
                fontSize = 38.sp,
                fontWeight = FontWeight.Black,
                fontFamily = VpnMaxMono,
                letterSpacing = (-1).sp,
            )
            Text(
                text = when {
                    ui.unlimited -> "sin límite"
                    remaining != null -> remaining.unit
                    else -> ""
                },
                color = VpnMaxColors.Muted,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 8.dp, bottom = 7.dp),
            )
        }

        if (!ui.unlimited) {
            Spacer(Modifier.height(12.dp))
            UsageBar(fraction = ui.fractionLeft, color = barColor)
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "Usado ${ui.usedGb?.let { Format.gb(it).toString() } ?: "—"}",
                    color = VpnMaxColors.Muted,
                    fontSize = 12.sp,
                    fontFamily = VpnMaxMono,
                )
                Text(
                    text = ui.totalGb?.let { "de $it GB" } ?: "",
                    color = VpnMaxColors.Faint,
                    fontSize = 12.sp,
                    fontFamily = VpnMaxMono,
                )
            }
        }
    }
}

/** Barra de datos que QUEDAN: se vacía de derecha a izquierda al gastar. */
@Composable
private fun UsageBar(fraction: Float, color: Color) {
    val animated by animateFloatAsState(
        targetValue = fraction.coerceIn(0f, 1f),
        animationSpec = tween(900, easing = FastOutSlowInEasing),
        label = "usage-bar",
    )
    val shape = RoundedCornerShape(50)
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(8.dp)
            .clip(shape)
            .background(VpnMaxColors.Line),
    ) {
        if (animated > 0.002f) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(animated)
                    .fillMaxHeight()
                    .clip(shape)
                    .background(color),
            )
        }
    }
}

// ------------------------------------------------------------------ mosaicos

@Composable
private fun ExpiryTile(ui: AccountUi.Ready, secondsLeft: Long?, modifier: Modifier) {
    val color = when {
        secondsLeft == null -> VpnMaxColors.Text
        secondsLeft <= DAY -> VpnMaxColors.Coral
        secondsLeft <= 3 * DAY -> VpnMaxColors.Amber
        else -> VpnMaxColors.Text
    }
    SheetCard(modifier) {
        TileLabel("VENCE")
        Text(
            text = if (ui.expiresAt == null) "Nunca" else PlanTime.countdown(secondsLeft ?: 0L),
            color = color,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 6.dp),
        )
        Text(
            text = ui.expiresAt?.takeIf { (secondsLeft ?: 0L) > 0L }?.let { PlanTime.dateTime(it) }
                ?: if (ui.expiresAt == null) "plan sin fecha límite" else "renueva para seguir",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}

/** Consumo acumulado: lo único medible en un plan ilimitado. */
@Composable
private fun UsedTile(ui: AccountUi.Ready, modifier: Modifier) {
    SheetCard(modifier) {
        TileLabel("USADO")
        Text(
            text = ui.usedGb?.let { Format.gb(it).toString() } ?: "—",
            color = VpnMaxColors.Text,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 6.dp),
        )
        Text(
            text = "sin límite de datos",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}

@Composable
private fun DevicesTile(ui: AccountUi.Ready, modifier: Modifier) {
    SheetCard(modifier) {
        TileLabel("DISPOSITIVOS")
        Text(
            text = devicesText(ui),
            color = VpnMaxColors.Text,
            fontSize = 20.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(top = 6.dp),
        )
        Text(
            text = "en uso",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}

@Composable
private fun TileLabel(text: String) {
    Text(
        text = text,
        color = VpnMaxColors.Muted,
        fontSize = 10.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = 1.3.sp,
    )
}

// -------------------------------------------------------------------- estado

@Composable
private fun StatusLine(ui: AccountUi.Ready, secondsLeft: Long?) {
    val expired = secondsLeft != null && secondsLeft <= 0L
    val soon = secondsLeft != null && secondsLeft in 1L..(3 * DAY)
    val (text, color) = when {
        expired -> "Plan vencido" to VpnMaxColors.Coral
        ui.outOfData -> "Sin datos disponibles" to VpnMaxColors.Coral
        !ui.unlimited && ui.fractionLeft <= 0.15f -> "Te quedan pocos datos" to VpnMaxColors.Amber
        soon -> "Vence pronto" to VpnMaxColors.Amber
        ui.unlimited -> "Plan ilimitado" to VpnMaxColors.Signal
        else -> "Cuenta al día" to VpnMaxColors.Signal
    }
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        StatusDot(color, dotSize = 7.dp)
        Text(
            text = text,
            color = color,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(start = 8.dp),
        )
    }
}

@Composable
private fun NoPlan() {
    SheetCard {
        Text(
            text = "Sin plan activo",
            color = VpnMaxColors.Text,
            fontSize = 16.sp,
            fontWeight = FontWeight.SemiBold,
        )
        Text(
            text = "Elige un plan para empezar a conectar.",
            color = VpnMaxColors.Muted,
            fontSize = 13.sp,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
}

@Composable
private fun Unavailable(loading: Boolean) {
    SheetCard {
        Text(
            text = if (loading) "Cargando datos de la cuenta…" else "No se pudieron cargar los datos.",
            color = VpnMaxColors.Muted,
            fontSize = 13.sp,
        )
    }
}

/** Superficie base de los bloques de la hoja. */
@Composable
private fun SheetCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(18.dp)
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(VpnMaxColors.PanelHi)
            .border(1.dp, VpnMaxColors.LineSoft, shape)
            .padding(horizontal = 16.dp, vertical = 14.dp),
        content = content,
    )
}
