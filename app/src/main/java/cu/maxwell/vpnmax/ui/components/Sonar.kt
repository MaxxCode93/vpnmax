package cu.maxwell.vpnmax.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Logo con anillos de sonar que se expanden sin parar. Su color es el de la
 * calidad del enlace al servidor: lima si responde bien, coral si no responde.
 */
@Composable
fun SonarLogo(tint: Color, logoSize: Dp = 210.dp) {
    val k = (logoSize.value / 210f)
    val transition = rememberInfiniteTransition(label = "login-sonar")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(4200, easing = LinearEasing)),
        label = "login-sonar-phase",
    )

    Box(modifier = Modifier.size(logoSize), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val c = center
            val half = size.minDimension / 2f
            val start = 38.dp.toPx() * k.coerceAtLeast(0.5f)
            for (ring in 0..2) {
                val p = (phase + ring / 3f) % 1f
                drawCircle(
                    color = tint.copy(alpha = (1f - p) * 0.38f),
                    radius = start + (half - start) * p,
                    center = c,
                    style = Stroke(width = 1.6.dp.toPx()),
                )
            }
        }
        LogoMark(markSize = 68.dp * k.coerceIn(0.55f, 1f))
    }
}

