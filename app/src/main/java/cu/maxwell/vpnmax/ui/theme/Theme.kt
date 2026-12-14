package cu.maxwell.vpnmax.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Identidad "tinta y señal": fondo casi negro, superficies grafito y UN solo
 * color de señal (lima eléctrica) que significa "protegido / todo bien".
 * Coral = peligro o desconexión, ámbar = aviso o en curso, hielo = información.
 * Todo el color vive aquí para que la app sea coherente.
 */
object VpnMaxColors {
    val Ink = Color(0xFF07080A)
    val Panel = Color(0xFF101215)
    val PanelHi = Color(0xFF171A20)
    val Line = Color(0xFF242933)
    val LineSoft = Color(0xFF1A1E26)
    val Slate = Color(0xFF2B3550)

    val Signal = Color(0xFFB6F23B)
    val OnSignal = Color(0xFF0B1203)
    val Coral = Color(0xFFFF6A55)
    val Amber = Color(0xFFFFB547)
    val Ice = Color(0xFF8FD3FF)

    val Text = Color(0xFFF4F6F8)
    val Muted = Color(0xFF9097A6)
    val Faint = Color(0xFF5D6575)
}

/** Fuente para cifras y datos técnicos (velocidades, tiempos, direcciones). */
val VpnMaxMono: FontFamily = FontFamily.Monospace

private val scheme = darkColorScheme(
    primary = VpnMaxColors.Signal,
    onPrimary = VpnMaxColors.OnSignal,
    secondary = VpnMaxColors.Ice,
    tertiary = VpnMaxColors.Amber,
    background = VpnMaxColors.Ink,
    onBackground = VpnMaxColors.Text,
    surface = VpnMaxColors.Panel,
    onSurface = VpnMaxColors.Text,
    surfaceVariant = VpnMaxColors.PanelHi,
    onSurfaceVariant = VpnMaxColors.Muted,
    outline = VpnMaxColors.Line,
    error = VpnMaxColors.Coral,
)

private val vpnMaxTypography = Typography(
    displayLarge = TextStyle(
        fontSize = 40.sp,
        lineHeight = 44.sp,
        fontWeight = FontWeight.Black,
        letterSpacing = (-1).sp,
    ),
    headlineMedium = TextStyle(
        fontSize = 28.sp,
        lineHeight = 32.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.4).sp,
    ),
    titleMedium = TextStyle(
        fontSize = 17.sp,
        lineHeight = 22.sp,
        fontWeight = FontWeight.SemiBold,
    ),
    bodyMedium = TextStyle(
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontWeight = FontWeight.Normal,
    ),
    labelSmall = TextStyle(
        fontSize = 11.sp,
        lineHeight = 14.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = 1.4.sp,
    ),
)

private val vpnMaxShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(18.dp),
    large = RoundedCornerShape(24.dp),
    extraLarge = RoundedCornerShape(30.dp),
)

@Composable
fun VpnMaxTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = scheme,
        typography = vpnMaxTypography,
        shapes = vpnMaxShapes,
        content = content,
    )
}
