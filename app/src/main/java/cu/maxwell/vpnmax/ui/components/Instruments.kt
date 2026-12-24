package cu.maxwell.vpnmax.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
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
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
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
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin

/** Estado visible del enlace: lo que el botón principal comunica. */
enum class LinkState { Off, Connecting, On }

/**
 * Botón de encendido: es el centro de la app y a la vez el interruptor.
 *
 * Apagado: marcas de dial grises y símbolo de power apagado.
 * Conectando: un barrido ámbar recorre el dial.
 * Conectado: dial lima encendido y ondas lentas desde el núcleo.
 *
 * Sonar: cada medición real de ping al servidor lanza un anillo que se expande
 * desde el núcleo, con el color de la calidad del enlace. Si el servidor no
 * responde, no hay anillo: el silencio también es información.
 */
@Composable
fun PowerButton(
    state: LinkState,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    sonarTick: Int = 0,
    sonarColor: Color = VpnMaxColors.Signal,
    sonarActive: Boolean = false,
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

    // Un anillo por cada ping real; 1f = animación terminada (nada que dibujar).
    val sonar = remember { Animatable(1f) }
    LaunchedEffect(sonarTick) {
        if (sonarTick > 0 && sonarActive) {
            sonar.snapTo(0f)
            sonar.animateTo(1f, tween(2200, easing = LinearEasing))
        }
    }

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

        // Sonar del ping: nace en el núcleo y se apaga al llegar al borde.
        val sp = sonar.value
        if (sp < 1f) {
            val eased = 1f - (1f - sp) * (1f - sp)
            val fade = 1f - sp
            drawCircle(
                color = sonarColor.copy(alpha = 0.6f * fade * fade),
                radius = discR + (half - discR) * eased,
                center = c,
                style = Stroke(width = (3.2f - 2.2f * sp).dp.toPx()),
            )
        }

        // Ondas lentas de "enlace vivo".
        if (state == LinkState.On) {
            for (k in 0..1) {
                val p = (wave + k * 0.5f) % 1f
                val r = discR + (half * 0.84f - discR) * p
                drawCircle(
                    color = accent.copy(alpha = (1f - p) * 0.14f),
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
 * Anillo de datos: un dial de 54 marcas (el mismo lenguaje que el botón de
 * encendido) en un arco de 270°. `fraction` es lo que QUEDA (0..1): las marcas
 * encendidas son los datos disponibles, y se apagan de derecha a izquierda al
 * gastar. En el centro va el contenido (cifra y unidad).
 */
@Composable
fun DataRing(
    fraction: Float,
    color: Color,
    modifier: Modifier = Modifier,
    diameter: Dp = 140.dp,
    content: @Composable BoxScope.() -> Unit,
) {
    val animated by animateFloatAsState(
        targetValue = fraction.coerceIn(0f, 1f),
        animationSpec = tween(1100, easing = FastOutSlowInEasing),
        label = "ring-fraction",
    )
    val tint by animateColorAsState(targetValue = color, animationSpec = tween(400), label = "ring-tint")

    Box(modifier.size(diameter), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val c = center
            val half = this.size.minDimension / 2f
            val ticks = 54
            val startDeg = 135f
            val sweepDeg = 270f
            val outer = half * 0.98f
            val innerMinor = half * 0.87f
            val innerMajor = half * 0.80f
            val lit = animated * ticks

            for (i in 0 until ticks) {
                val deg = startDeg + sweepDeg * i / (ticks - 1)
                val rad = Math.toRadians(deg.toDouble())
                val dx = cos(rad).toFloat()
                val dy = sin(rad).toFloat()
                val major = i % 9 == 0
                val inner = if (major) innerMajor else innerMinor
                val fill = (lit - i).coerceIn(0f, 1f)
                drawLine(
                    color = lerp(VpnMaxColors.Line, tint, fill),
                    start = Offset(c.x + dx * inner, c.y + dy * inner),
                    end = Offset(c.x + dx * outer, c.y + dy * outer),
                    strokeWidth = (if (major) 2.6f else 1.8f).dp.toPx(),
                    cap = StrokeCap.Round,
                )
            }

            // Arco interior fino: pista + progreso con un resplandor suave.
            val r = half * 0.68f
            val topLeft = Offset(c.x - r, c.y - r)
            val arcSize = Size(r * 2f, r * 2f)
            drawArc(
                color = VpnMaxColors.Line.copy(alpha = 0.45f),
                startAngle = startDeg,
                sweepAngle = sweepDeg,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round),
            )
            if (animated > 0.004f) {
                drawArc(
                    color = tint.copy(alpha = 0.14f),
                    startAngle = startDeg,
                    sweepAngle = sweepDeg * animated,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = 10.dp.toPx(), cap = StrokeCap.Round),
                )
                drawArc(
                    color = tint.copy(alpha = 0.9f),
                    startAngle = startDeg,
                    sweepAngle = sweepDeg * animated,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = 3.dp.toPx(), cap = StrokeCap.Round),
                )
            }
        }
        content()
    }
}

/**
 * Gráfica de latencia: la línea de las últimas mediciones con relleno degradado,
 * guías de referencia y marcas rojas al pie donde el servidor no respondió.
 * `samples` va de más antigua a más reciente; `null` = sin respuesta.
 */
@Composable
fun Sparkline(
    samples: List<Double?>,
    color: Color,
    modifier: Modifier = Modifier,
    slots: Int = 30,
) {
    val tint by animateColorAsState(targetValue = color, animationSpec = tween(400), label = "spark-tint")

    Canvas(
        modifier
            .fillMaxWidth()
            .height(72.dp),
    ) {
        val data = samples.takeLast(slots)
        val offset = slots - data.size
        val stepX = size.width / (slots - 1).coerceAtLeast(1)
        val top = 8.dp.toPx()
        val bottomPad = 10.dp.toPx()
        val plotH = size.height - top - bottomPad
        val base = top + plotH
        val peak = max(120.0, (data.filterNotNull().maxOrNull() ?: 0.0) * 1.2)

        fun px(index: Int): Float = (offset + index) * stepX
        fun py(value: Double): Float = top + plotH * (1f - (value / peak).toFloat().coerceIn(0f, 1f))

        // Guías.
        val dash = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 7.dp.toPx()))
        for (g in 0..2) {
            val gy = top + plotH * g / 2f
            drawLine(
                color = VpnMaxColors.Line.copy(alpha = 0.55f),
                start = Offset(0f, gy),
                end = Offset(size.width, gy),
                strokeWidth = 1.dp.toPx(),
                pathEffect = dash,
            )
        }

        // Tramos continuos de respuestas.
        var i = 0
        while (i < data.size) {
            if (data[i] == null) {
                i++
                continue
            }
            var j = i
            while (j + 1 < data.size && data[j + 1] != null) j++

            if (j == i) {
                drawCircle(tint, radius = 2.dp.toPx(), center = Offset(px(i), py(data[i]!!)))
            } else {
                val line = Path()
                val fill = Path()
                for (k in i..j) {
                    val x = px(k)
                    val y = py(data[k]!!)
                    if (k == i) {
                        line.moveTo(x, y)
                        fill.moveTo(x, base)
                        fill.lineTo(x, y)
                    } else {
                        line.lineTo(x, y)
                        fill.lineTo(x, y)
                    }
                }
                fill.lineTo(px(j), base)
                fill.close()
                drawPath(
                    path = fill,
                    brush = Brush.verticalGradient(
                        colors = listOf(tint.copy(alpha = 0.30f), Color.Transparent),
                        startY = top,
                        endY = base,
                    ),
                )
                drawPath(
                    path = line,
                    color = tint,
                    style = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round),
                )
            }
            i = j + 1
        }

        // Marcas de pérdida.
        data.forEachIndexed { index, value ->
            if (value == null) {
                drawLine(
                    color = VpnMaxColors.Coral,
                    start = Offset(px(index), size.height - bottomPad + 2.dp.toPx()),
                    end = Offset(px(index), size.height),
                    strokeWidth = 2.dp.toPx(),
                    cap = StrokeCap.Round,
                )
            }
        }

        // Último punto con halo.
        val last = data.lastOrNull()
        if (last != null) {
            val center = Offset(px(data.lastIndex), py(last))
            drawCircle(tint.copy(alpha = 0.25f), radius = 7.dp.toPx(), center = center)
            drawCircle(tint, radius = 3.5.dp.toPx(), center = center)
        }
    }
}

/** Bloque gris que respira mientras carga el contenido real. */
@Composable
fun Skeleton(modifier: Modifier = Modifier, shape: Shape = RoundedCornerShape(8.dp)) {
    val transition = rememberInfiniteTransition(label = "skeleton")
    val a by transition.animateFloat(
        initialValue = 0.30f,
        targetValue = 0.70f,
        animationSpec = infiniteRepeatable(tween(900, easing = FastOutSlowInEasing), RepeatMode.Reverse),
        label = "skeleton-alpha",
    )
    Box(
        modifier
            .clip(shape)
            .background(VpnMaxColors.Line.copy(alpha = a)),
    )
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

/** Icono oficial "Escudo Dúo" de la marca: usado en la app y en el lanzador. */
@Composable
fun LogoMark(modifier: Modifier = Modifier, markSize: Dp = 30.dp) {
    Canvas(modifier.size(markSize)) {
        val s = size.minDimension
        val r = CornerRadius(s * 0.233f)

        // Fondo grafito/tinta con borde sutil
        drawRoundRect(
            brush = Brush.linearGradient(
                colors = listOf(VpnMaxColors.PanelHi, VpnMaxColors.Ink),
                start = Offset.Zero,
                end = Offset(s, s),
            ),
            cornerRadius = r,
        )
        drawRoundRect(
            color = VpnMaxColors.Line,
            cornerRadius = r,
            style = Stroke(width = (s * 0.017f).coerceAtLeast(1f)),
        )

        // Escudo principal
        val shield = Path().apply {
            moveTo(s * 0.50f, s * 0.142f)
            lineTo(s * 0.792f, s * 0.250f)
            lineTo(s * 0.792f, s * 0.492f)
            cubicTo(
                s * 0.792f, s * 0.667f,
                s * 0.667f, s * 0.792f,
                s * 0.50f, s * 0.867f,
            )
            cubicTo(
                s * 0.333f, s * 0.792f,
                s * 0.208f, s * 0.667f,
                s * 0.208f, s * 0.492f,
            )
            lineTo(s * 0.208f, s * 0.250f)
            close()
        }
        drawPath(path = shield, color = VpnMaxColors.Panel)

        // Segundo plano derecho del escudo
        val rightHalf = Path().apply {
            moveTo(s * 0.50f, s * 0.167f)
            lineTo(s * 0.767f, s * 0.267f)
            lineTo(s * 0.767f, s * 0.492f)
            cubicTo(
                s * 0.767f, s * 0.650f,
                s * 0.650f, s * 0.767f,
                s * 0.50f, s * 0.833f,
            )
            close()
        }
        drawPath(path = rightHalf, color = VpnMaxColors.PanelHi.copy(alpha = 0.75f))

        // Borde lima del escudo
        drawPath(
            path = shield,
            brush = Brush.verticalGradient(
                colors = listOf(Color(0xFFC8FF4D), Color(0xFF9BE01E)),
                startY = s * 0.142f,
                endY = s * 0.867f,
            ),
            style = Stroke(width = s * 0.042f, join = StrokeJoin.Round),
        )

        // Barra superior lima
        drawRoundRect(
            color = VpnMaxColors.Signal,
            topLeft = Offset(s * 0.433f, s * 0.225f),
            size = Size(s * 0.133f, s * 0.033f),
            cornerRadius = CornerRadius(s * 0.017f),
        )

        // M principal
        val mPath = Path().apply {
            moveTo(s * 0.333f, s * 0.608f)
            lineTo(s * 0.333f, s * 0.367f)
            lineTo(s * 0.50f, s * 0.525f)
            lineTo(s * 0.667f, s * 0.367f)
            lineTo(s * 0.667f, s * 0.608f)
        }
        drawPath(
            path = mPath,
            color = VpnMaxColors.Text,
            style = Stroke(width = s * 0.058f, cap = StrokeCap.Round, join = StrokeJoin.Round),
        )

        // Vértice de señal en Hielo
        val iceAccent = Path().apply {
            moveTo(s * 0.425f, s * 0.454f)
            lineTo(s * 0.50f, s * 0.525f)
            lineTo(s * 0.575f, s * 0.454f)
        }
        drawPath(
            path = iceAccent,
            color = VpnMaxColors.Ice,
            style = Stroke(width = s * 0.058f, cap = StrokeCap.Round, join = StrokeJoin.Round),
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

/** Punto de estado con halo suave. */
@Composable
fun StatusDot(color: Color, modifier: Modifier = Modifier, dotSize: Dp = 8.dp) {
    val tint by animateColorAsState(targetValue = color, animationSpec = tween(400), label = "dot")
    Box(
        modifier
            .size(dotSize)
            .background(tint.copy(alpha = 0.22f), CircleShape)
            .padding(dotSize / 4f)
            .background(tint, CircleShape),
    )
}
