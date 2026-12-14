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
import androidx.compose.ui.unit.dp
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors

/**
 * Fondo de la app: tinta casi negra, rejilla de puntos y un halo de color
 * detrás del botón principal que cambia con el estado del túnel.
 *
 * La rejilla es un Canvas estático (se dibuja una vez); solo el halo se
 * redibuja al animar el color. Cero imágenes, cero dependencias.
 */
@Composable
fun InkBackground(glow: Color, modifier: Modifier = Modifier) {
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
                color = VpnMaxColors.Line.copy(alpha = 0.7f),
                strokeWidth = 1.6.dp.toPx(),
                cap = StrokeCap.Round,
            )
        }

        Canvas(Modifier.fillMaxSize()) {
            val center = Offset(size.width / 2f, size.height * 0.31f)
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
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(24.dp)
    Column(
        modifier = modifier
            .clip(shape)
            .background(VpnMaxColors.Panel.copy(alpha = 0.94f), shape)
            .border(1.dp, VpnMaxColors.Line, shape)
            .padding(contentPadding),
        content = content,
    )
}
