package cu.maxwell.vpnmax.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PointMode
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors

/**
 * Fondo de la app: tinta casi negra, rejilla de puntos, anillos de sonar
 * concéntricos y un halo de color detrás del botón principal que cambia con el
 * estado del túnel.
 *
 * Todo es Canvas estático salvo el halo, que solo se redibuja al animar el
 * color. Cero imágenes, cero dependencias.
 */
@Composable
fun InkBackground(
    glow: Color,
    modifier: Modifier = Modifier,
    /** Altura relativa (0..1) del centro del sonar. */
    focusY: Float = 0.31f,
) {
    val tint by animateColorAsState(
        targetValue = glow,
        animationSpec = tween(900),
        label = "ink-glow",
    )

    Box(modifier.fillMaxSize()) {
        Canvas(Modifier.fillMaxSize()) {
            drawRect(VpnMaxColors.Ink)

            val step = 26.dp.toPx()
            val points = ArrayList<Offset>()
            var y = step / 2f
            while (y < size.height) {
                var x = step / 2f
                while (x < size.width) {
                    points.add(Offset(x, y))
                    x += step
                }
                y += step
            }
            drawPoints(
                points = points,
                pointMode = PointMode.Points,
                color = VpnMaxColors.Line.copy(alpha = 0.55f),
                strokeWidth = 1.6.dp.toPx(),
                cap = StrokeCap.Round,
            )

            // Anillos de sonar: la "carta de navegación" sobre la que late el ping.
            val center = Offset(size.width / 2f, size.height * focusY)
            for (k in 1..4) {
                drawCircle(
                    color = VpnMaxColors.Line.copy(alpha = 0.34f - k * 0.05f),
                    radius = size.width * (0.22f + 0.2f * k),
                    center = center,
                    style = Stroke(width = 1.dp.toPx()),
                )
            }
        }

        Canvas(Modifier.fillMaxSize()) {
            val center = Offset(size.width / 2f, size.height * focusY)
            val radius = size.width * 0.95f
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(tint.copy(alpha = 0.20f), Color.Transparent),
                    center = center,
                    radius = radius,
                ),
                radius = radius,
                center = center,
            )
            // La rejilla se desvanece hacia abajo para que las tarjetas respiren.
            drawRect(
                brush = Brush.verticalGradient(
                    0.55f to Color.Transparent,
                    1f to VpnMaxColors.Ink.copy(alpha = 0.92f),
                ),
            )
        }
    }
}

/** Contenedor base de la interfaz: grafito con borde fino, sin brillos. */
@Composable
fun Panel(
    modifier: Modifier = Modifier,
    contentPadding: PaddingValues = PaddingValues(horizontal = 20.dp, vertical = 18.dp),
    borderColor: Color = VpnMaxColors.Line,
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(24.dp)
    Column(
        modifier = modifier
            .clip(shape)
            .background(VpnMaxColors.Panel.copy(alpha = 0.94f), shape)
            .border(1.dp, borderColor, shape)
            .padding(contentPadding),
        content = content,
    )
}
