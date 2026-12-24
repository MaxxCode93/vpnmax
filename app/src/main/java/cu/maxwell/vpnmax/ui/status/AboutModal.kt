package cu.maxwell.vpnmax.ui.status

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.animation.core.Animatable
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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
import androidx.compose.ui.graphics.TileMode
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.BuildConfig
import cu.maxwell.vpnmax.ui.components.ButtonTone
import cu.maxwell.vpnmax.ui.components.Panel
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.components.SonarLogo
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin

private const val TAGLINE = "Tu conexión, sin fronteras."
private const val EMAIL = "carlosmaxwell93@gmail.com"
private const val WHATSAPP = "5355770892"
private const val GITHUB = "https://github.com/MaxxCode93"
private const val FACEBOOK = "https://facebook.com/carlos.maxwell93"

/** Toques sobre el logo para desbloquear el mensaje oculto. */
private const val EASTER_TAPS = 7

/**
 * "Acerca de": pantalla completa con una red de nodos que flota, auroras de color, el logo
 * con sonar (toca el logo: onda expansiva y chispas; siete toques, sorpresa), título con
 * destello, lema que se escribe solo y créditos.
 *
 * Todo es Canvas y animaciones de Compose: cero imágenes, cero dependencias.
 */
@Composable
fun AboutModal(onClose: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val version = remember {
        runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }
            .getOrNull() ?: "—"
    }

    var taps by remember { mutableIntStateOf(0) }
    var showEaster by remember { mutableStateOf(false) }
    LaunchedEffect(taps) {
        if (taps > 0 && taps % EASTER_TAPS == 0) {
            showEaster = true
            delay(3200)
            showEaster = false
        }
    }

    Box(
        modifier = modifier
            .fillMaxSize()
            .background(VpnMaxColors.Ink)
            // El modal es opaco y absorbe los toques: nada llega a la pantalla de atrás.
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {},
    ) {
        AuroraAndNetwork()

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 24.dp)
                .padding(top = 8.dp, bottom = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // ---------------------------------------------------------- cerrar
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                CloseButton(onClose)
            }

            // ------------------------------------------------------------ héroe
            BoxWithConstraints(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center,
            ) {
                val available = maxHeight
                // Lo que queda tras el título y el lema es para el logo.
                val logo = (available - 96.dp).coerceAtMost(200.dp)
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    if (logo >= 80.dp) {
                        InteractiveLogo(logoSize = logo, taps = taps, onTap = { taps++ })
                    }
                    if (available >= 56.dp) ShimmerTitle()
                    if (available >= 84.dp) Tagline(showEaster = showEaster, modifier = Modifier.padding(top = 4.dp))
                }
            }

            // ----------------------------------------------------- píldoras
            Reveal(delayMillis = 250) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FeaturePill("Cifrado")
                    FeaturePill("Un toque")
                    FeaturePill("Sin fronteras")
                }
            }
            Spacer(Modifier.height(14.dp))

            // ------------------------------------------------------ tarjeta dev & redes
            Reveal(delayMillis = 360) {
                Panel(
                    modifier = Modifier.fillMaxWidth(),
                    contentPadding = PaddingValues(16.dp),
                ) {
                    // Cabecera de creador + versión
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(
                            modifier = Modifier
                                .size(46.dp)
                                .clip(CircleShape)
                                .background(
                                    Brush.linearGradient(
                                        listOf(VpnMaxColors.Signal, VpnMaxColors.Ice),
                                    ),
                                )
                                .padding(2.dp)
                                .clip(CircleShape)
                                .background(VpnMaxColors.PanelHi),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = "CM",
                                color = VpnMaxColors.Signal,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = 0.5.sp,
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                Text(
                                    text = "Carlos Maxwell",
                                    color = VpnMaxColors.Text,
                                    fontSize = 15.sp,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Text(
                                    text = "@Maxwell",
                                    color = VpnMaxColors.Signal,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(VpnMaxColors.Signal.copy(alpha = 0.12f))
                                        .padding(horizontal = 7.dp, vertical = 2.dp),
                                )
                            }
                            Text(
                                text = "RhaSoft Team · 2026",
                                color = VpnMaxColors.Muted,
                                fontSize = 12.sp,
                                modifier = Modifier.padding(top = 2.dp),
                            )
                        }
                        Text(
                            text = "v$version (${BuildConfig.VERSION_CODE})",
                            color = VpnMaxColors.Ice,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            fontFamily = VpnMaxMono,
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(VpnMaxColors.Ice.copy(alpha = 0.10f))
                                .border(1.dp, VpnMaxColors.Ice.copy(alpha = 0.28f), RoundedCornerShape(8.dp))
                                .padding(horizontal = 8.dp, vertical = 4.dp),
                        )
                    }

                    Spacer(Modifier.height(14.dp))
                    AboutDivider()
                    Spacer(Modifier.height(12.dp))

                    Text(
                        text = "CONTACTO Y REDES",
                        color = VpnMaxColors.Faint,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.3.sp,
                    )
                    Spacer(Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        SocialTile(
                            title = "Correo",
                            subtitle = "carlosmaxwell93",
                            accent = VpnMaxColors.Ice,
                            kind = SocialKind.Email,
                            modifier = Modifier.weight(1f),
                        ) {
                            context.openExternal(
                                Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:$EMAIL"))
                                    .putExtra(Intent.EXTRA_SUBJECT, "VPN Max"),
                            )
                        }
                        SocialTile(
                            title = "WhatsApp",
                            subtitle = "+53 55770892",
                            accent = VpnMaxColors.Signal,
                            kind = SocialKind.WhatsApp,
                            modifier = Modifier.weight(1f),
                        ) {
                            context.openExternal(
                                Intent(
                                    Intent.ACTION_VIEW,
                                    Uri.parse("https://wa.me/$WHATSAPP?text=" + Uri.encode("Hola, te escribo desde VPN Max")),
                                ),
                            )
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        SocialTile(
                            title = "GitHub",
                            subtitle = "@MaxxCode93",
                            accent = VpnMaxColors.Text,
                            kind = SocialKind.GitHub,
                            modifier = Modifier.weight(1f),
                        ) {
                            context.openExternal(Intent(Intent.ACTION_VIEW, Uri.parse(GITHUB)))
                        }
                        SocialTile(
                            title = "Facebook",
                            subtitle = "carlos.maxwell93",
                            accent = Color(0xFF5B9BFF),
                            kind = SocialKind.Facebook,
                            modifier = Modifier.weight(1f),
                        ) {
                            context.openExternal(Intent(Intent.ACTION_VIEW, Uri.parse(FACEBOOK)))
                        }
                    }
                }
            }
            Spacer(Modifier.height(14.dp))
            SignalButton(text = "Cerrar", tone = ButtonTone.Ghost, onClick = onClose)
        }
    }
}

// ------------------------------------------------------------------- fondo

private class Node(val x: Float, val y: Float, val kx: Int, val ky: Int, val seed: Float)

/**
 * Fondo vivo: tres auroras que derivan y una red de nodos que flotan, se enlazan entre sí
 * cuando se acercan y se encienden en lima. Las posiciones son función de una sola fase
 * (0..1) con desplazamientos enteros, así el bucle no da saltos.
 */
@Composable
private fun AuroraAndNetwork() {
    val nodes = remember {
        val rnd = kotlin.random.Random(26)
        List(34) {
            Node(
                x = rnd.nextFloat(),
                y = rnd.nextFloat(),
                kx = listOf(-2, -1, 1, 2)[rnd.nextInt(4)],
                ky = listOf(-1, 1)[rnd.nextInt(2)],
                seed = rnd.nextFloat() * 6.2831855f,
            )
        }
    }
    val transition = rememberInfiniteTransition(label = "about-bg")
    val drift by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(110_000, easing = LinearEasing)),
        label = "about-drift",
    )
    val aurora by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(16_000, easing = LinearEasing)),
        label = "about-aurora",
    )

    Canvas(Modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        val a = (aurora * 2.0 * PI).toFloat()

        // Auroras.
        fun blob(color: Color, cx: Float, cy: Float, r: Float) {
            drawCircle(
                brush = Brush.radialGradient(listOf(color, Color.Transparent), center = Offset(cx, cy), radius = r),
                radius = r,
                center = Offset(cx, cy),
            )
        }
        blob(VpnMaxColors.Signal.copy(alpha = 0.20f), w * (0.30f + 0.18f * sin(a)), h * (0.22f + 0.06f * cos(a)), w * 0.95f)
        blob(VpnMaxColors.Ice.copy(alpha = 0.14f), w * (0.75f + 0.16f * cos(a)), h * (0.55f + 0.10f * sin(a)), w * 0.85f)
        blob(VpnMaxColors.Amber.copy(alpha = 0.07f), w * (0.40f + 0.20f * sin(a + 2f)), h * (0.88f - 0.06f * cos(a)), w * 0.8f)

        // Nodos.
        val tau = (drift * 2.0 * PI).toFloat()
        val pts = nodes.map { n ->
            val fx = ((n.x + n.kx * drift) % 1f + 1f) % 1f
            val fy = ((n.y + n.ky * drift) % 1f + 1f) % 1f
            // Un temblor suave para que no vayan en línea recta.
            Offset(
                fx * w + 7.dp.toPx() * sin(tau * 6f + n.seed),
                fy * h + 7.dp.toPx() * cos(tau * 5f + n.seed),
            )
        }
        val reach = 118.dp.toPx()
        for (i in pts.indices) {
            for (j in i + 1 until pts.size) {
                val d = hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)
                if (d < reach) {
                    val t = 1f - d / reach
                    drawLine(
                        color = VpnMaxColors.Signal.copy(alpha = 0.22f * t),
                        start = pts[i],
                        end = pts[j],
                        strokeWidth = 1.dp.toPx(),
                    )
                }
            }
        }
        pts.forEachIndexed { i, p ->
            val glow = 0.5f + 0.5f * sin(tau * 8f + nodes[i].seed)
            drawCircle(VpnMaxColors.Signal.copy(alpha = 0.10f + 0.10f * glow), radius = 6.dp.toPx(), center = p)
            drawCircle(VpnMaxColors.Text.copy(alpha = 0.35f + 0.4f * glow), radius = 1.7.dp.toPx(), center = p)
        }

        // Viñeta: los bordes se funden con la tinta y el contenido gana contraste.
        drawRect(
            brush = Brush.verticalGradient(
                0f to VpnMaxColors.Ink.copy(alpha = 0.55f),
                0.35f to Color.Transparent,
                0.65f to Color.Transparent,
                1f to VpnMaxColors.Ink.copy(alpha = 0.85f),
            ),
        )
    }
}

// -------------------------------------------------------------------- logo

/**
 * Logo con sonar. Al tocarlo lanza una onda expansiva con chispas y un rebote; tras
 * [EASTER_TAPS] toques aparece un mensaje y vibra el teléfono.
 */
@Composable
private fun InteractiveLogo(logoSize: androidx.compose.ui.unit.Dp, taps: Int, onTap: () -> Unit) {
    val haptics = LocalHapticFeedback.current
    val burst = remember { Animatable(1f) }
    val bounce = remember { Animatable(1f) }

    // Un solo efecto por toque: así la onda siempre arranca desde cero.
    LaunchedEffect(taps) {
        if (taps == 0) return@LaunchedEffect
        if (taps % EASTER_TAPS == 0) haptics.performHapticFeedback(HapticFeedbackType.LongPress)
        burst.snapTo(0f)
        bounce.snapTo(0.88f)
        launch {
            bounce.animateTo(1f, spring(dampingRatio = Spring.DampingRatioHighBouncy, stiffness = Spring.StiffnessLow))
        }
        burst.animateTo(1f, tween(950, easing = LinearEasing))
    }

    Box(contentAlignment = Alignment.Center) {
        Box(
            modifier = Modifier
                .scale(bounce.value)
                .clip(CircleShape)
                .clickable(
                    interactionSource = remember { MutableInteractionSource() },
                    indication = null,
                    role = Role.Button,
                    onClickLabel = "Lanzar una onda",
                    onClick = onTap,
                ),
        ) {
            SonarLogo(tint = VpnMaxColors.Signal, logoSize = logoSize)
        }

        // Onda expansiva y chispas, por encima del logo.
        Canvas(Modifier.size(logoSize * 1.9f)) {
            val p = burst.value
            if (p >= 1f) return@Canvas
            val c = center
            val reach = size.minDimension / 2f
            val ease = 1f - (1f - p) * (1f - p) * (1f - p)
            val fade = 1f - p
            drawCircle(
                color = VpnMaxColors.Signal.copy(alpha = 0.7f * fade),
                radius = reach * ease,
                center = c,
                style = Stroke(width = (4f * fade + 1f).dp.toPx()),
            )
            drawCircle(
                color = VpnMaxColors.Ice.copy(alpha = 0.4f * fade),
                radius = reach * ease * 0.72f,
                center = c,
                style = Stroke(width = 1.5.dp.toPx()),
            )
            val rays = 18
            for (i in 0 until rays) {
                val ang = (i * 2.0 * PI / rays).toFloat() + (taps % 5) * 0.11f
                val d0 = reach * ease * 0.55f
                val d1 = reach * ease * (0.55f + 0.38f * fade)
                drawLine(
                    color = (if (i % 2 == 0) VpnMaxColors.Signal else VpnMaxColors.Ice).copy(alpha = fade),
                    start = Offset(c.x + cos(ang) * d0, c.y + sin(ang) * d0),
                    end = Offset(c.x + cos(ang) * d1, c.y + sin(ang) * d1),
                    strokeWidth = 2.dp.toPx(),
                    cap = StrokeCap.Round,
                )
            }
        }
    }
}

// ------------------------------------------------------------------- título

/** "VPN MAX" con una franja de luz que lo recorre. */
@Composable
private fun ShimmerTitle() {
    val transition = rememberInfiniteTransition(label = "about-title")
    val sweep by transition.animateFloat(
        initialValue = -0.3f,
        targetValue = 1.3f,
        animationSpec = infiniteRepeatable(tween(3200, easing = LinearEasing), RepeatMode.Restart),
        label = "about-sweep",
    )
    val band = 520f
    val x = sweep * 900f
    Text(
        text = "VPN MAX",
        style = TextStyle(
            brush = Brush.linearGradient(
                colors = listOf(VpnMaxColors.Text, VpnMaxColors.Signal, VpnMaxColors.Ice, VpnMaxColors.Text),
                start = Offset(x - band, 0f),
                end = Offset(x, 0f),
                tileMode = TileMode.Clamp,
            ),
            fontSize = 36.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = 6.sp,
        ),
    )
}

/** El lema se escribe letra a letra, con cursor. */
@Composable
private fun Tagline(showEaster: Boolean, modifier: Modifier = Modifier) {
    var shown by remember { mutableIntStateOf(0) }
    LaunchedEffect(Unit) {
        delay(500)
        for (i in 1..TAGLINE.length) {
            shown = i
            delay(42)
        }
    }
    val blink = rememberInfiniteTransition(label = "about-cursor")
    val cursorAlpha by blink.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(520), RepeatMode.Reverse),
        label = "about-cursor-alpha",
    )
    if (showEaster) {
        // Siete toques en el logo: mensaje oculto en lugar del lema.
        Text(
            text = "✦ Gracias por usar VPN Max ✦",
            color = VpnMaxColors.Signal,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
            letterSpacing = 0.6.sp,
            modifier = modifier,
        )
        return
    }
    Row(modifier = modifier, verticalAlignment = Alignment.CenterVertically) {
        Text(
            text = TAGLINE.take(shown),
            color = VpnMaxColors.Muted,
            fontSize = 14.sp,
            textAlign = TextAlign.Center,
        )
        Box(
            Modifier
                .padding(start = 2.dp)
                .size(width = 2.dp, height = 15.dp)
                .background(VpnMaxColors.Signal.copy(alpha = if (shown < TAGLINE.length) 1f else cursorAlpha)),
        )
    }
}

// ----------------------------------------------------------------- piezas

@Composable
private fun CloseButton(onClose: () -> Unit) {
    Box(
        modifier = Modifier
            .size(44.dp)
            .clip(CircleShape)
            .background(VpnMaxColors.Panel.copy(alpha = 0.8f))
            .border(1.dp, VpnMaxColors.Line, CircleShape)
            .clickable(onClickLabel = "Cerrar", role = Role.Button, onClick = onClose),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.size(14.dp)) {
            val s = Stroke(width = 2.dp.toPx(), cap = StrokeCap.Round)
            drawLine(VpnMaxColors.Text, Offset(0f, 0f), Offset(size.width, size.height), s.width, s.cap)
            drawLine(VpnMaxColors.Text, Offset(size.width, 0f), Offset(0f, size.height), s.width, s.cap)
        }
    }
}

@Composable
private fun FeaturePill(text: String) {
    val shape = RoundedCornerShape(50)
    Text(
        text = text.uppercase(),
        color = VpnMaxColors.Signal,
        fontSize = 10.sp,
        fontWeight = FontWeight.Bold,
        letterSpacing = 1.1.sp,
        maxLines = 1,
        modifier = Modifier
            .clip(shape)
            .background(VpnMaxColors.Signal.copy(alpha = 0.10f))
            .border(1.dp, VpnMaxColors.Signal.copy(alpha = 0.30f), shape)
            .padding(horizontal = 10.dp, vertical = 6.dp),
    )
}

private enum class SocialKind { Email, WhatsApp, GitHub, Facebook }

@Composable
private fun SocialTile(
    title: String,
    subtitle: String,
    accent: Color,
    kind: SocialKind,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed) 0.96f else 1f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "social-scale",
    )
    val shape = RoundedCornerShape(14.dp)

    Row(
        modifier = modifier
            .scale(scale)
            .clip(shape)
            .background(VpnMaxColors.PanelHi)
            .border(1.dp, accent.copy(alpha = 0.25f), shape)
            .clickable(
                interactionSource = interaction,
                indication = null,
                role = Role.Button,
                onClick = onClick,
            )
            .padding(horizontal = 11.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        Box(
            modifier = Modifier
                .size(30.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(accent.copy(alpha = 0.14f)),
            contentAlignment = Alignment.Center,
        ) {
            SocialGlyph(kind = kind, color = accent)
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                color = VpnMaxColors.Text,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
            )
            Text(
                text = subtitle,
                color = VpnMaxColors.Muted,
                fontSize = 10.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun SocialGlyph(kind: SocialKind, color: Color) {
    Canvas(Modifier.size(16.dp)) {
        val w = size.width
        val h = size.height
        val stroke = Stroke(width = 1.7.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
        when (kind) {
            SocialKind.Email -> {
                drawRoundRect(
                    color = color,
                    topLeft = Offset(w * 0.08f, h * 0.20f),
                    size = Size(w * 0.84f, h * 0.60f),
                    cornerRadius = CornerRadius(2.5.dp.toPx()),
                    style = stroke,
                )
                val flap = Path().apply {
                    moveTo(w * 0.12f, h * 0.25f)
                    lineTo(w * 0.50f, h * 0.56f)
                    lineTo(w * 0.88f, h * 0.25f)
                }
                drawPath(flap, color = color, style = stroke)
            }
            SocialKind.WhatsApp -> {
                val bubble = Path().apply {
                    moveTo(w * 0.50f, h * 0.10f)
                    cubicTo(w * 0.78f, h * 0.10f, w * 0.90f, h * 0.30f, w * 0.90f, h * 0.50f)
                    cubicTo(w * 0.90f, h * 0.72f, w * 0.73f, h * 0.88f, w * 0.50f, h * 0.88f)
                    lineTo(w * 0.32f, h * 0.88f)
                    lineTo(w * 0.14f, h * 0.92f)
                    lineTo(w * 0.20f, h * 0.74f)
                    cubicTo(w * 0.12f, h * 0.65f, w * 0.10f, h * 0.58f, w * 0.10f, h * 0.50f)
                    cubicTo(w * 0.10f, h * 0.26f, w * 0.28f, h * 0.10f, w * 0.50f, h * 0.10f)
                    close()
                }
                drawPath(bubble, color = color, style = stroke)
                val phone = Path().apply {
                    moveTo(w * 0.36f, h * 0.36f)
                    quadraticTo(w * 0.42f, h * 0.58f, w * 0.64f, h * 0.64f)
                }
                drawPath(phone, color = color, style = stroke)
            }
            SocialKind.GitHub -> {
                // Corchetes de código </>
                val left = Path().apply {
                    moveTo(w * 0.36f, h * 0.26f)
                    lineTo(w * 0.12f, h * 0.50f)
                    lineTo(w * 0.36f, h * 0.74f)
                }
                val right = Path().apply {
                    moveTo(w * 0.64f, h * 0.26f)
                    lineTo(w * 0.88f, h * 0.50f)
                    lineTo(w * 0.64f, h * 0.74f)
                }
                drawPath(left, color = color, style = stroke)
                drawPath(right, color = color, style = stroke)
                drawLine(color, Offset(w * 0.56f, h * 0.22f), Offset(w * 0.44f, h * 0.78f), stroke.width, StrokeCap.Round)
            }
            SocialKind.Facebook -> {
                drawCircle(color = color, radius = w * 0.44f, style = stroke)
                val f = Path().apply {
                    moveTo(w * 0.60f, h * 0.26f)
                    lineTo(w * 0.52f, h * 0.26f)
                    cubicTo(w * 0.46f, h * 0.26f, w * 0.45f, h * 0.30f, w * 0.45f, h * 0.36f)
                    lineTo(w * 0.45f, h * 0.76f)
                    moveTo(w * 0.35f, h * 0.50f)
                    lineTo(w * 0.58f, h * 0.50f)
                }
                drawPath(f, color = color, style = stroke)
            }
        }
    }
}

private fun Context.openExternal(intent: Intent) {
    runCatching { startActivity(intent) }.onFailure {
        Toast.makeText(this, "No hay aplicación disponible para abrir este enlace.", Toast.LENGTH_SHORT).show()
    }
}

@Composable
private fun AboutDivider() {
    Box(
        Modifier
            .fillMaxWidth()
            .height(1.dp)
            .background(VpnMaxColors.LineSoft),
    )
}
