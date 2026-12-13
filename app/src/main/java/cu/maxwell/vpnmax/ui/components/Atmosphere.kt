package cu.maxwell.vpnmax.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors

/**
 * Fondo "aurora": tres halos de color que respiran muy lentamente sobre un
 * degradado nocturno. Es un Canvas: cero imágenes, cero dependencias.
 */
@Composable
fun AuroraBackground(modifier: Modifier = Modifier, intensity: Float = 1f) {
    val breathe = rememberInfiniteTransition(label = "aurora")
    val t by breathe.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(
            animation = tween(18000, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse,
        ),
        label = "aurora-t",
    )

    Canvas(modifier.fillMaxSize()) {
        drawRect(
            brush = Brush.verticalGradient(
                listOf(
                    VpnMaxColors.Void,
                    VpnMaxColors.Night,
                    VpnMaxColors.Deep.copy(alpha = 0.85f),
                    VpnMaxColors.Void,
                ),
            ),
        )

        fun halo(center: Offset, radius: Float, color: Color, strength: Float) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(color.copy(alpha = strength * intensity), Color.Transparent),
                    center = center,
                    radius = radius,
                ),
                radius = radius,
                center = center,
            )
        }

        halo(
            center = Offset(size.width * (0.18f + 0.05f * t), size.height * (0.10f + 0.06f * t)),
            radius = size.minDimension * 1.05f,
            color = VpnMaxColors.Violet,
            strength = 0.34f,
        )
        halo(
            center = Offset(size.width * (0.88f - 0.06f * t), size.height * (0.22f + 0.10f * t)),
            radius = size.minDimension * 0.85f,
            color = VpnMaxColors.Cyan,
            strength = 0.22f,
        )
        halo(
            center = Offset(size.width * (0.55f + 0.12f * (1f - t)), size.height * (1.02f - 0.08f * t)),
            radius = size.minDimension * 0.95f,
            color = VpnMaxColors.Mint,
            strength = 0.18f,
        )
    }
}

/** Tarjeta translúcida con borde de luz: el contenedor base de la interfaz. */
@Composable
fun GlassCard(
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    val shape = RoundedCornerShape(28.dp)
    Box(
        modifier = modifier
            .background(
                brush = Brush.verticalGradient(
                    listOf(
                        VpnMaxColors.Surface.copy(alpha = 0.92f),
                        VpnMaxColors.Deep.copy(alpha = 0.88f),
                    ),
                ),
                shape = shape,
            )
            .border(
                width = 1.dp,
                brush = Brush.linearGradient(
                    listOf(
                        VpnMaxColors.Mint.copy(alpha = 0.35f),
                        VpnMaxColors.Violet.copy(alpha = 0.25f),
                        VpnMaxColors.Line.copy(alpha = 0.6f),
                    ),
                ),
                shape = shape,
            )
            .padding(horizontal = 20.dp, vertical = 18.dp),
    ) {
        content()
    }
}
