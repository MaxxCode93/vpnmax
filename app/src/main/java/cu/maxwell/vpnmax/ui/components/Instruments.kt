package cu.maxwell.vpnmax.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors

/**
 * Orbe de estado del túnel.
 *
 * Conectado: anillos que se expanden y núcleo encendido.
 * Desconectado: aro punteado giratorio y núcleo apagado.
 */
@Composable
fun StateOrb(connected: Boolean, modifier: Modifier = Modifier) {
    val spin = rememberInfiniteTransition(label = "orb")
    val rotation by spin.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(12000, easing = LinearEasing), RepeatMode.Restart),
        label = "orb-rotation",
    )
    val pulse by spin.animateFloat(
        initialValue = 0.86f,
        targetValue = 1.0f,
        animationSpec = infiniteRepeatable(tween(2600, easing = LinearEasing), RepeatMode.Reverse),
        label = "orb-pulse",
    )

    Canvas(modifier.size(148.dp)) {
        val center = Offset(size.width / 2f, size.height / 2f)
        val base = size.minDimension / 2f - 6.dp.toPx()
        val accent = if (connected) VpnMaxColors.Mint else VpnMaxColors.Muted

        // Aro exterior discontinuo, girando siempre.
        val segments = 48
        repeat(segments) { index ->
            val angle = (index.toFloat() / segments) * 360f + rotation
            val radians = Math.toRadians(angle.toDouble())
            val r = base
            val x = center.x + (r * Math.cos(radians)).toFloat()
            val y = center.y + (r * Math.sin(radians)).toFloat()
            val alpha = if (connected) 0.75f else 0.35f
            drawCircle(
                color = accent.copy(alpha = alpha),
                radius = if (connected) 2.4f.dp.toPx() else 1.6f.dp.toPx(),
                center = Offset(x, y),
            )
        }

        if (connected) {
            repeat(3) { ring ->
                val r = base * (0.55f + 0.18f * ring) * pulse
                drawCircle(
                    brush = Brush.radialGradient(
                        colors = listOf(Color.Transparent, accent.copy(alpha = 0.10f)),
                        center = center,
                        radius = r,
                    ),
                    radius = r,
                    center = center,
                )
            }
        }

        // Núcleo de cristal.
        drawCircle(
            brush = Brush.radialGradient(
                colors = if (connected) {
                    listOf(VpnMaxColors.Mint, VpnMaxColors.Cyan.copy(alpha = 0.85f), VpnMaxColors.Deep)
                } else {
                    listOf(
                        VpnMaxColors.Surface,
                        VpnMaxColors.Deep.copy(alpha = 0.95f),
                        VpnMaxColors.Void,
                    )
                },
                center = Offset(center.x - base * 0.25f, center.y - base * 0.35f),
                radius = base * 0.85f,
            ),
            radius = base * 0.62f,
            center = center,
        )
        drawCircle(
            color = accent.copy(alpha = if (connected) 0.9f else 0.5f),
            radius = base * 0.62f,
            center = center,
            style = Stroke(width = 1.2f.dp.toPx()),
        )
    }
}

/**
 * Aro de cuota: arco con degradado menta→cian→violeta.
 * `progress` 0..1 = parte consumida.
 */
@Composable
fun QuotaRing(progress: Float, modifier: Modifier = Modifier, unlimited: Boolean = false) {
    val target = progress.coerceIn(0f, 1f)
    val animated by animateFloatAsState(
        targetValue = target,
        animationSpec = spring(dampingRatio = Spring.DampingRatioLowBouncy),
        label = "quota",
    )

    Canvas(modifier.size(132.dp)) {
        val stroke = 9.dp.toPx()
        val inset = stroke / 2f + 2.dp.toPx()
        val arcSize = androidx.compose.ui.geometry.Size(
            size.width - inset * 2,
            size.height - inset * 2,
        )
        val topLeft = Offset(inset, inset)

        drawArc(
            color = VpnMaxColors.Line,
            startAngle = 0f,
            sweepAngle = 360f,
            useCenter = false,
            topLeft = topLeft,
            size = arcSize,
            style = Stroke(width = stroke, cap = StrokeCap.Round),
            alpha = 0.55f,
        )

        val brush = if (unlimited) {
            Brush.sweepGradient(
                listOf(
                    VpnMaxColors.Mint,
                    VpnMaxColors.Cyan,
                    VpnMaxColors.Violet,
                    VpnMaxColors.Mint,
                ),
            )
        } else {
            Brush.sweepGradient(
                listOf(
                    VpnMaxColors.Mint,
                    VpnMaxColors.Cyan,
                    VpnMaxColors.Violet,
                    VpnMaxColors.Rose,
                    VpnMaxColors.Mint,
                ),
            )
        }

        val sweep = if (unlimited) 360f else 360f * animated
        drawArc(
            brush = brush,
            startAngle = -90f,
            sweepAngle = sweep,
            useCenter = false,
            topLeft = topLeft,
            size = arcSize,
            style = Stroke(width = stroke, cap = StrokeCap.Round),
        )
    }
}

/**
 * Botón principal con degradado, brillo y pulsación elástica.
 * No usa Material Button para poder controlar el degradado al 100 %.
 */
@Composable
fun GradientButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    colors: List<Color> = listOf(VpnMaxColors.Mint, VpnMaxColors.Cyan),
    contentColor: Color = Color(0xFF03110E),
    height: Int = 56,
    trailing: String? = null,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.975f else 1f,
        animationSpec = spring(dampingRatio = Spring.DampingRatioMediumBouncy, stiffness = Spring.StiffnessMedium),
        label = "press",
    )

    val shape = RoundedCornerShape(20.dp)
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(height.dp)
            .scale(scale)
            .clip(shape)
            .background(
                brush = Brush.linearGradient(
                    colors = colors.map { it.copy(alpha = if (enabled) 1f else 0.35f) },
                ),
            )
            .clickable(
                enabled = enabled,
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            ),
    ) {
        // Brillo superior tipo cristal.
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        listOf(Color.White.copy(alpha = 0.16f), Color.Transparent),
                    ),
                ),
        )
        Row(
            modifier = Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = text,
                color = contentColor,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )
            if (trailing != null) {
                Text(
                    text = "  $trailing",
                    color = contentColor.copy(alpha = 0.7f),
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                )
            }
        }
    }
}
