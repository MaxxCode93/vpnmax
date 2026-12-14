package cu.maxwell.vpnmax.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlin.math.cos
import kotlin.math.sin

/** Estado visible del enlace: lo que el botón principal comunica. */
enum class LinkState { Off, Connecting, On }

/**
 * Botón de encendido: es el centro de la app y a la vez el interruptor.
 *
 * Apagado: marcas de dial grises y símbolo de power apagado.
 * Conectando: un barrido ámbar recorre el dial.
 * Conectado: dial lima encendido y ondas que se expanden desde el núcleo.
 *
 * Solo se lee la animación que hace falta en cada estado, así que apagado
 * no consume frames.
 */
@Composable
fun PowerButton(
    state: LinkState,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val accent by animateColorAsState(
        targetValue = when (state) {
            LinkState.On -> VpnMaxColors.Signal
            LinkState.Connecting -> VpnMaxColors.Amber
            LinkState.Off -> VpnMaxColors.Muted
        },
        animationSpec = tween(500),
        label = "power-accent",
    )
    val glow by animateFloatAsState(
        targetValue = if (state == LinkState.On) 1f else 0f,
        animationSpec = tween(700),
        label = "power-glow",
    )
    val lit by animateFloatAsState(
        targetValue = if (state == LinkState.Off) 0f else 1f,
        animationSpec = tween(500),
        label = "power-lit",
    )

    val transition = rememberInfiniteTransition(label = "power")
    val spin by transition.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(1800, easing = LinearEasing)),
        label = "power-spin",
    )
    val wave by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(3200, easing = LinearEasing)),
        label = "power-wave",
    )

    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val pressScale by animateFloatAsState(
        targetValue = if (pressed) 0.965f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "power-press",
    )

    val description = when (state) {
        LinkState.On -> "Conectado. Toca para desconectar"
        LinkState.Connecting -> "Procesando"
        LinkState.Off -> "Desconectado. Toca para conectar"
    }

    Canvas(
        modifier
            .size(236.dp)
            .scale(pressScale)
            .clip(CircleShape)
            .semantics { contentDescription = description }
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onClick = onClick,
            ),
    ) {
        val c = Offset(size.width / 2f, size.height / 2f)
        val half = size.minDimension / 2f
        val discR = half * 0.66f
        val tickOuter = half * 0.97f
        val tickInner = half * 0.88f
        val tickMajorInner = half * 0.83f
        val tickCount = 72

        // Ondas: nacen en el núcleo y mueren al llegar al dial.
        if (state == LinkState.On) {
            for (k in 0..1) {
                val p = (wave + k * 0.5f) % 1f
                val r = discR + (half * 0.84f - discR) * p
                drawCircle(
                    color = accent.copy(alpha = (1f - p) * 0.30f),
                    radius = r,
                    center = c,
                    style = Stroke(width = 1.5.dp.toPx()),
                )
            }
        }

        // Halo.
        if (glow > 0.01f) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(accent.copy(alpha = 0.28f * glow), Color.Transparent),
                    center = c,
                    radius = half,
                ),
                radius = half,
                center = c,
            )
        }

        // Dial de marcas.
        for (i in 0 until tickCount) {
            val deg = i * (360f / tickCount)
            val rad = Math.toRadians(deg.toDouble())
            val dx = cos(rad).toFloat()
            val dy = sin(rad).toFloat()

            val strength = when (state) {
                LinkState.On -> 1f
                LinkState.Connecting -> {
                    // Cabeza del barrido en `spin`, cola que se apaga detrás.
                    val d = (((spin - deg) % 360f) + 360f) % 360f
                    if (d < 150f) 1f - d / 150f else 0f
                }
                LinkState.Off -> 0f
            }
            val major = i % 6 == 0
            val inner = if (major) tickMajorInner else tickInner
            drawLine(
                color = lerp(VpnMaxColors.Line, accent, strength),
                start = Offset(c.x + dx * inner, c.y + dy * inner),
                end = Offset(c.x + dx * tickOuter, c.y + dy * tickOuter),
                strokeWidth = (if (major) 2.4f else 1.6f).dp.toPx(),
                cap = StrokeCap.Round,
            )
        }

        // Núcleo.
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(VpnMaxColors.PanelHi, VpnMaxColors.Panel),
                center = Offset(c.x, c.y - discR * 0.3f),
                radius = discR * 1.4f,
            ),
            radius = discR,
            center = c,
        )
        if (glow > 0.01f) {
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(accent.copy(alpha = 0.20f * glow), Color.Transparent),
                    center = c,
                    radius = discR,
                ),
                radius = discR,
                center = c,
            )
        }
        drawCircle(
            color = lerp(VpnMaxColors.Line, accent.copy(alpha = 0.9f), lit),
            radius = discR,
            center = c,
            style = Stroke(width = 2.dp.toPx()),
        )

        // Símbolo de power.
        val g = discR * 0.38f
        val strokeW = 5.dp.toPx()
        drawArc(
            color = accent,
            startAngle = -50f,
            sweepAngle = 280f,
            useCenter = false,
            topLeft = Offset(c.x - g, c.y - g),
            size = Size(g * 2f, g * 2f),
            style = Stroke(width = strokeW, cap = StrokeCap.Round),
        )
        drawLine(
            color = accent,
            start = Offset(c.x, c.y - g * 1.2f),
            end = Offset(c.x, c.y - g * 0.1f),
            strokeWidth = strokeW,
            cap = StrokeCap.Round,
        )
    }
}

/**
 * Barra de cuota segmentada. `remaining` es la parte que QUEDA (0..1):
 * los segmentos encendidos son los GB disponibles, como un indicador de carga.
 */
@Composable
fun QuotaGauge(
    remaining: Float,
    color: Color,
    modifier: Modifier = Modifier,
    segments: Int = 28,
) {
    val animated by animateFloatAsState(
        targetValue = remaining.coerceIn(0f, 1f),
        animationSpec = tween(900, easing = FastOutSlowInEasing),
        label = "quota",
    )
    val tint by animateColorAsState(targetValue = color, animationSpec = tween(400), label = "quota-tint")

    Canvas(
        modifier
            .fillMaxWidth()
            .height(14.dp),
    ) {
        val gap = 3.dp.toPx()
        val segW = (size.width - gap * (segments - 1)) / segments
        val litSegments = animated * segments
        val radius = CornerRadius(3.dp.toPx())

        for (i in 0 until segments) {
            val x = i * (segW + gap)
            drawRoundRect(
                color = VpnMaxColors.Line.copy(alpha = 0.55f),
                topLeft = Offset(x, 0f),
                size = Size(segW, size.height),
                cornerRadius = radius,
            )
            val fill = (litSegments - i).coerceIn(0f, 1f)
            if (fill > 0f) {
                drawRoundRect(
                    color = tint.copy(alpha = 0.35f + 0.65f * fill),
                    topLeft = Offset(x, 0f),
                    size = Size(segW, size.height),
                    cornerRadius = radius,
                )
            }
        }
    }
}

enum class ButtonTone { Signal, Coral, Ghost }

/** Botón de acción: sólido (señal), de peligro (coral) o fantasma (borde). */
@Composable
fun SignalButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    loading: Boolean = false,
    tone: ButtonTone = ButtonTone.Signal,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.98f else 1f,
        animationSpec = spring(
            dampingRatio = Spring.DampingRatioMediumBouncy,
            stiffness = Spring.StiffnessMedium,
        ),
        label = "button-press",
    )

    val background: Color
    val foreground: Color
    val border: Color
    when (tone) {
        ButtonTone.Signal -> {
            background = VpnMaxColors.Signal
            foreground = VpnMaxColors.OnSignal
            border = Color.Transparent
        }
        ButtonTone.Coral -> {
            background = VpnMaxColors.Coral.copy(alpha = 0.14f)
            foreground = VpnMaxColors.Coral
            border = VpnMaxColors.Coral.copy(alpha = 0.5f)
        }
        ButtonTone.Ghost -> {
            background = Color.Transparent
            foreground = VpnMaxColors.Text
            border = VpnMaxColors.Line
        }
    }

    val shape = RoundedCornerShape(18.dp)
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(56.dp)
            .scale(scale)
            .alpha(if (enabled) 1f else 0.4f)
            .clip(shape)
            .background(background)
            .border(1.dp, border, shape)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled && !loading,
                role = Role.Button,
                onClick = onClick,
            ),
        contentAlignment = Alignment.Center,
    ) {
        if (loading) {
            CircularProgressIndicator(
                modifier = Modifier.size(20.dp),
                color = foreground,
                strokeWidth = 2.dp,
            )
        } else {
            Text(
                text = text,
                color = foreground,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 0.2.sp,
            )
        }
    }
}

/** Monograma "M" de la marca: cuadrado de señal con la M en negativo. */
@Composable
fun LogoMark(modifier: Modifier = Modifier, markSize: Dp = 30.dp) {
    Canvas(modifier.size(markSize)) {
        val s = size.minDimension
        drawRoundRect(
            color = VpnMaxColors.Signal,
            cornerRadius = CornerRadius(s * 0.30f),
        )
        val path = Path().apply {
            moveTo(s * 0.27f, s * 0.70f)
            lineTo(s * 0.27f, s * 0.32f)
            lineTo(s * 0.50f, s * 0.56f)
            lineTo(s * 0.73f, s * 0.32f)
            lineTo(s * 0.73f, s * 0.70f)
        }
        drawPath(
            path = path,
            color = VpnMaxColors.OnSignal,
            style = Stroke(width = s * 0.11f, cap = StrokeCap.Round, join = StrokeJoin.Round),
        )
    }
}

/** Etiqueta pequeña con color de estado (plan, vencimiento…). */
@Composable
fun Chip(text: String, color: Color, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(50)
    Text(
        text = text,
        color = color,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 1.1.sp,
        modifier = modifier
            .clip(shape)
            .background(color.copy(alpha = 0.12f))
            .border(1.dp, color.copy(alpha = 0.32f), shape)
            .padding(horizontal = 10.dp, vertical = 5.dp),
    )
}
