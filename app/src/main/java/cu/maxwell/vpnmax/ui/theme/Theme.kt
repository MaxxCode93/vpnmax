package cu.maxwell.vpnmax.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/**
 * Paleta "aurora nocturna": fondo casi negro con azul profundo, acentos menta
 * y violeta. Todo el color vive aquí para que la app sea coherente.
 */
object VpnMaxColors {
    val Void = Color(0xFF04060D)
    val Night = Color(0xFF070B16)
    val Deep = Color(0xFF0C1526)
    val Surface = Color(0xFF111D31)
    val Line = Color(0xFF1E2C44)

    val Mint = Color(0xFF4FE3C1)
    val Cyan = Color(0xFF38BDF8)
    val Violet = Color(0xFF9B7BFF)
    val Rose = Color(0xFFFF7AB6)
    val Amber = Color(0xFFFFC46B)
    val Danger = Color(0xFFFF6B6B)

    val Text = Color(0xFFF3F7FF)
    val Muted = Color(0xFF93A4C2)
    val Shadow = Color(0xFF000000)
}

private val scheme = darkColorScheme(
    primary = VpnMaxColors.Mint,
    secondary = VpnMaxColors.Violet,
    tertiary = VpnMaxColors.Cyan,
    background = VpnMaxColors.Void,
    surface = VpnMaxColors.Deep,
    surfaceVariant = VpnMaxColors.Surface,
    onPrimary = Color(0xFF03110E),
    onBackground = VpnMaxColors.Text,
    onSurface = VpnMaxColors.Text,
    error = VpnMaxColors.Danger,
)

private val vpnMaxTypography = Typography(
    displayLarge = TextStyle(
        fontSize = 40.sp,
        lineHeight = 44.sp,
        fontWeight = FontWeight.Black,
        letterSpacing = (-0.5).sp,
    ),
    headlineMedium = TextStyle(
        fontSize = 26.sp,
        lineHeight = 30.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = (-0.2).sp,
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
        fontWeight = FontWeight.Medium,
        letterSpacing = 1.2.sp,
    ),
)

private val vpnMaxShapes = Shapes(
    extraSmall = androidx.compose.foundation.shape.RoundedCornerShape(10.dp),
    small = androidx.compose.foundation.shape.RoundedCornerShape(14.dp),
    medium = androidx.compose.foundation.shape.RoundedCornerShape(20.dp),
    large = androidx.compose.foundation.shape.RoundedCornerShape(28.dp),
    extraLarge = androidx.compose.foundation.shape.RoundedCornerShape(36.dp),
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
