package cu.maxwell.vpnmax.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

// Paleta base de VPN Max. Se refina en la fase de diseño (F4).
object VpnMaxColors {
    val Night = Color(0xFF0B0F1A)
    val Deep = Color(0xFF111827)
    val Aurora = Color(0xFF22D3EE)
    val Violet = Color(0xFF8B5CF6)
    val Text = Color(0xFFF8FAFC)
    val Muted = Color(0xFF94A3B8)
}

private val scheme = darkColorScheme(
    primary = VpnMaxColors.Aurora,
    secondary = VpnMaxColors.Violet,
    background = VpnMaxColors.Night,
    surface = VpnMaxColors.Deep,
    onPrimary = VpnMaxColors.Text,
    onBackground = VpnMaxColors.Text,
    onSurface = VpnMaxColors.Text,
)

@Composable
fun VpnMaxTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = scheme, content = content)
}
