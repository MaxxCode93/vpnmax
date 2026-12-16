package cu.maxwell.vpnmax.ui.status

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.vpn.VpnProtocol
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors

/**
 * Selector compacto del modo de conexión (píldora segmentada).
 *
 * Solo se pinta cuando el servidor ofrece más de un modo. Se deshabilita con el túnel arriba o
 * mientras se conecta: Android admite una sola VPN activa y cambiar de modo exige estar desconectado.
 */
@Composable
fun ProtocolSelector(
    options: List<VpnProtocol>,
    selected: VpnProtocol,
    enabled: Boolean,
    onSelect: (VpnProtocol) -> Unit,
    modifier: Modifier = Modifier,
) {
    val shape = RoundedCornerShape(50)
    Row(
        modifier = modifier
            .clip(shape)
            .background(VpnMaxColors.Panel)
            .border(1.dp, VpnMaxColors.Line, shape)
            .padding(3.dp)
            .alpha(if (enabled) 1f else 0.55f),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        options.forEach { option ->
            val active = option == selected
            val background by animateColorAsState(
                targetValue = if (active) VpnMaxColors.Signal.copy(alpha = 0.16f) else Color.Transparent,
                animationSpec = tween(200),
                label = "protocol-bg",
            )
            Text(
                text = option.label,
                color = if (active) VpnMaxColors.Signal else VpnMaxColors.Muted,
                fontSize = 12.sp,
                fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                maxLines = 1,
                modifier = Modifier
                    .clip(shape)
                    .background(background)
                    .clickable(
                        enabled = enabled && !active,
                        onClickLabel = "Usar ${option.label}",
                        role = Role.RadioButton,
                    ) { onSelect(option) }
                    .padding(horizontal = 14.dp, vertical = 7.dp),
            )
        }
    }
}
