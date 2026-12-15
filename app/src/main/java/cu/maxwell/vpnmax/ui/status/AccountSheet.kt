package cu.maxwell.vpnmax.ui.status

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.network.PingQuality
import cu.maxwell.vpnmax.core.network.PingSnapshot
import cu.maxwell.vpnmax.core.network.ServerInfo
import cu.maxwell.vpnmax.core.util.Format
import cu.maxwell.vpnmax.core.util.PlanTime
import cu.maxwell.vpnmax.ui.components.ButtonTone
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.components.qualityColor
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono

/** Hoja inferior con el detalle de la cuenta. Los datos salen de `/me`. */
@Composable
fun AccountSheet(
    email: String?,
    ui: AccountUi,
    ping: PingSnapshot,
    tunnelPort: Int?,
    confirmLogout: Boolean,
    onBuy: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val ready = ui as? AccountUi.Ready
    val shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp)

    val planName = when {
        ready == null -> "—"
        else -> ready.plan ?: "Sin plan activo"
    }
    val expires = when {
        ready == null -> "—"
        ready.expiresAt != null -> PlanTime.dateTime(ready.expiresAt)
        ready.unlimited -> "Nunca"
        else -> "—"
    }
    val devices = when {
        ready == null -> "—"
        ready.devicesUsed != null && ready.maxDevices != null -> "${ready.devicesUsed} de ${ready.maxDevices}"
        ready.maxDevices != null -> "máx. ${ready.maxDevices}"
        else -> "—"
    }
    val latency = when {
        ping.quality == PingQuality.Down -> "sin respuesta"
        ping.typicalMs != null -> "${Format.ms(ping.typicalMs)} ms"
        else -> "midiendo…"
    }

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
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 16.dp),
    ) {
        Box(
            modifier = Modifier
                .align(Alignment.CenterHorizontally)
                .size(width = 40.dp, height = 4.dp)
                .clip(CircleShape)
                .background(VpnMaxColors.Line),
        )
        Spacer(Modifier.height(14.dp))

        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(VpnMaxColors.PanelHi)
                    .border(1.dp, VpnMaxColors.Line, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = email?.firstOrNull()?.uppercaseChar()?.toString() ?: "·",
                    color = VpnMaxColors.Signal,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Black,
                )
            }
            Column(modifier = Modifier.padding(start = 14.dp)) {
                Text(
                    text = email ?: "Cargando cuenta…",
                    color = VpnMaxColors.Text,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = planName,
                    color = VpnMaxColors.Muted,
                    fontSize = 12.sp,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
        }

        Spacer(Modifier.height(14.dp))
        InfoRow("Vence", expires)
        InfoRow("Dispositivos", devices)
        InfoRow("Servidor", ServerInfo.DISPLAY_NAME)
        InfoRow("Latencia", latency, valueColor = qualityColor(ping.quality))
        InfoRow(
            label = "Protocolo",
            value = if (tunnelPort != null) "AmneziaWG · UDP $tunnelPort" else "AmneziaWG",
            last = true,
        )

        Spacer(Modifier.height(14.dp))
        SignalButton(
            text = if (ready?.hasPlan == true) "Renovar o recargar plan" else "Elegir un plan",
            onClick = onBuy,
        )
        Spacer(Modifier.height(8.dp))
        SignalButton(
            text = if (confirmLogout) "Toca otra vez para cerrar sesión" else "Cerrar sesión",
            tone = ButtonTone.Coral,
            onClick = onLogout,
        )
    }
}

@Composable
private fun InfoRow(
    label: String,
    value: String,
    valueColor: Color = VpnMaxColors.Text,
    last: Boolean = false,
) {
    Column {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(text = label, color = VpnMaxColors.Muted, fontSize = 13.sp)
            Spacer(Modifier.width(16.dp))
            Text(
                text = value,
                color = valueColor,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                fontFamily = VpnMaxMono,
            )
        }
        if (!last) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(VpnMaxColors.LineSoft),
            )
        }
    }
}
