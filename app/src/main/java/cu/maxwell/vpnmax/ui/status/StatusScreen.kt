package cu.maxwell.vpnmax.ui.status

import android.app.Activity
import android.net.VpnService
import android.os.SystemClock
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.Account
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.ApiException
import cu.maxwell.vpnmax.core.vpn.AwgConfig
import cu.maxwell.vpnmax.core.vpn.AwgEngine
import cu.maxwell.vpnmax.ui.components.ButtonTone
import cu.maxwell.vpnmax.ui.components.Chip
import cu.maxwell.vpnmax.ui.components.InkBackground
import cu.maxwell.vpnmax.ui.components.LinkState
import cu.maxwell.vpnmax.ui.components.LogoMark
import cu.maxwell.vpnmax.ui.components.Panel
import cu.maxwell.vpnmax.ui.components.PowerButton
import cu.maxwell.vpnmax.ui.components.QuotaGauge
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono
import java.time.LocalDate
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun StatusScreen(api: ApiClient, tokenStore: TokenStore, onLogout: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val engine = remember { AwgEngine(context) }

    var account by remember { mutableStateOf<Account?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var lastMessage by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var exporting by remember { mutableStateOf(false) }
    var tunnelUp by remember { mutableStateOf(engine.refreshState().name == "UP") }
    var awg by remember { mutableStateOf<AwgConfig?>(null) }
    var pendingProfile by remember { mutableStateOf<String?>(null) }
    var showAccount by remember { mutableStateOf(false) }
    var confirmLogout by remember { mutableStateOf(false) }

    // Métricas en vivo del túnel.
    var downBps by remember { mutableLongStateOf(0L) }
    var upBps by remember { mutableLongStateOf(0L) }
    var sessionBytes by remember { mutableLongStateOf(0L) }
    var elapsedSec by remember { mutableLongStateOf(0L) }

    val saveProfile = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/x-openvpn-profile"),
    ) { uri ->
        val content = pendingProfile
        pendingProfile = null
        if (uri != null && content != null) {
            runCatching {
                context.contentResolver.openOutputStream(uri)?.use { it.write(content.toByteArray()) }
            }.onSuccess { message = "Perfil guardado. Impórtalo en tu cliente OpenVPN." }
                .onFailure { message = "No se pudo guardar el perfil." }
        }
    }

    fun startTunnel() {
        busy = true
        scope.launch {
            try {
                val raw = withContext(Dispatchers.IO) { api.amneziawgConfig() }
                awg = AwgConfig.parse(raw)
                withContext(Dispatchers.IO) { engine.connect(raw) }
                tunnelUp = engine.refreshState().name == "UP"
                if (!tunnelUp) message = "El túnel no arrancó. Revisa el log."
            } catch (exc: Exception) {
                message = describe(exc)
            } finally {
                busy = false
            }
        }
    }

    fun stopTunnel() {
        busy = true
        scope.launch {
            try {
                withContext(Dispatchers.IO) { engine.disconnect() }
                tunnelUp = engine.refreshState().name == "UP"
                // El servidor suma el consumo cada minuto: refresca la cuota al cerrar.
                runCatching { withContext(Dispatchers.IO) { api.me() } }.getOrNull()?.let { account = it }
            } catch (exc: Exception) {
                message = "No se pudo desconectar: ${exc.message}"
            } finally {
                busy = false
            }
        }
    }

    val vpnPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            startTunnel()
        } else {
            message = "Android necesita tu permiso de VPN para conectar."
        }
    }

    fun toggle() {
        if (busy) return
        message = null
        if (tunnelUp) {
            stopTunnel()
            return
        }
        val intent = VpnService.prepare(context)
        if (intent != null) {
            vpnPermission.launch(intent)
            return
        }
        startTunnel()
    }

    // Carga inicial de la cuenta.
    LaunchedEffect(Unit) {
        try {
            account = withContext(Dispatchers.IO) { api.me() }
        } catch (exc: Exception) {
            message = describe(exc)
        }
    }

    // Avisos: se muestran 5 s y se retiran solos.
    LaunchedEffect(message) {
        val current = message
        if (current != null) {
            lastMessage = current
            delay(5000)
            if (message == current) message = null
        }
    }

    // Lectura de tráfico cada segundo mientras el túnel está arriba.
    LaunchedEffect(tunnelUp) {
        if (!tunnelUp) {
            downBps = 0L
            upBps = 0L
            sessionBytes = 0L
            elapsedSec = 0L
            return@LaunchedEffect
        }
        val started = SystemClock.elapsedRealtime()
        var lastRx = -1L
        var lastTx = -1L
        while (true) {
            val traffic = withContext(Dispatchers.IO) { engine.traffic() }
            if (traffic != null) {
                if (lastRx >= 0L) {
                    downBps = (traffic.first - lastRx).coerceAtLeast(0L)
                    upBps = (traffic.second - lastTx).coerceAtLeast(0L)
                }
                lastRx = traffic.first
                lastTx = traffic.second
                sessionBytes = traffic.first + traffic.second
            }
            elapsedSec = (SystemClock.elapsedRealtime() - started) / 1000L
            // Cada 30 s se actualiza la cuota restante.
            if (elapsedSec > 0L && elapsedSec % 30L == 0L) {
                runCatching { withContext(Dispatchers.IO) { api.me() } }.getOrNull()?.let { account = it }
            }
            delay(1000)
        }
    }

    BackHandler(enabled = showAccount) {
        showAccount = false
        confirmLogout = false
    }

    // ------------------------------------------------------------ derivados
    val acc = account
    val link = when {
        busy -> LinkState.Connecting
        tunnelUp -> LinkState.On
        else -> LinkState.Off
    }
    val unlimited = acc?.unlimited == true
    val hasPlan = unlimited || acc?.plan != null
    val total = acc?.trafficGb ?: 0
    val remaining = acc?.remainingGb
    val fractionLeft = when {
        unlimited -> 1f
        remaining == null || total <= 0 -> 0f
        else -> ((remaining ?: 0.0) / total).toFloat().coerceIn(0f, 1f)
    }
    val gaugeColor = when {
        unlimited -> VpnMaxColors.Signal
        acc == null || !hasPlan -> VpnMaxColors.Faint
        fractionLeft <= 0.02f -> VpnMaxColors.Coral
        fractionLeft <= 0.15f -> VpnMaxColors.Amber
        else -> VpnMaxColors.Signal
    }
    val days = daysLeft(acc?.expiresAt)
    val expiryText: String? = when {
        unlimited && acc?.expiresAt == null -> "Sin vencimiento"
        days == null -> null
        days < 0L -> "Vencido"
        days == 0L -> "Vence hoy"
        days == 1L -> "Vence mañana"
        else -> "Vence en $days días"
    }
    val expiryColor = when {
        days != null && days <= 0L -> VpnMaxColors.Coral
        days != null && days <= 3L -> VpnMaxColors.Amber
        else -> VpnMaxColors.Muted
    }
    val glow = when (link) {
        LinkState.On -> VpnMaxColors.Signal
        LinkState.Connecting -> VpnMaxColors.Amber
        LinkState.Off -> VpnMaxColors.Slate
    }
    val headline = when (link) {
        LinkState.On -> "Protegido"
        LinkState.Connecting -> if (tunnelUp) "Desconectando…" else "Conectando…"
        LinkState.Off -> "Sin protección"
    }
    val subline = when (link) {
        LinkState.On -> formatElapsed(elapsedSec)
        LinkState.Connecting -> if (tunnelUp) "Cerrando el túnel" else "Estableciendo túnel cifrado"
        LinkState.Off -> if (acc != null && !hasPlan) {
            "No tienes un plan activo"
        } else {
            "Toca el botón para conectar"
        }
    }
    val initial = acc?.email?.firstOrNull()?.uppercaseChar()?.toString() ?: "·"

    Box(modifier = Modifier.fillMaxSize()) {
        InkBackground(glow = glow)

        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding(),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .heightIn(min = maxHeight)
                    .padding(horizontal = 20.dp)
                    .padding(top = 12.dp, bottom = 16.dp),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                TopBar(initial = initial, link = link) { showAccount = true }

                // ------------------------------------------------------ héroe
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    PowerButton(
                        state = link,
                        enabled = !busy,
                        onClick = { toggle() },
                    )
                    Spacer(Modifier.height(20.dp))
                    Crossfade(targetState = headline, label = "headline") { text ->
                        Text(
                            text = text,
                            color = VpnMaxColors.Text,
                            fontSize = 30.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = (-0.6).sp,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = subline,
                        color = if (link == LinkState.On) VpnMaxColors.Signal else VpnMaxColors.Muted,
                        fontSize = if (link == LinkState.On) 16.sp else 14.sp,
                        fontFamily = if (link == LinkState.On) VpnMaxMono else FontFamily.Default,
                        fontWeight = if (link == LinkState.On) FontWeight.Bold else FontWeight.Normal,
                        textAlign = TextAlign.Center,
                    )
                }

                // ----------------------------------------------- métricas y cuota
                Column {
                    AnimatedVisibility(
                        visible = link == LinkState.On,
                        enter = fadeIn() + expandVertically(),
                        exit = fadeOut() + shrinkVertically(),
                    ) {
                        Column {
                            Panel(
                                modifier = Modifier.fillMaxWidth(),
                                contentPadding = androidx.compose.foundation.layout.PaddingValues(
                                    horizontal = 20.dp,
                                    vertical = 14.dp,
                                ),
                            ) {
                                Row(modifier = Modifier.fillMaxWidth()) {
                                    Metric("↓ BAJADA", formatRate(downBps), Modifier.weight(1f))
                                    Metric("↑ SUBIDA", formatRate(upBps), Modifier.weight(1f))
                                    Metric("SESIÓN", formatBytes(sessionBytes), Modifier.weight(1f))
                                }
                            }
                            Spacer(Modifier.height(12.dp))
                        }
                    }

                    Panel(modifier = Modifier.fillMaxWidth()) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = if (unlimited) "DATOS" else "DATOS RESTANTES",
                                color = VpnMaxColors.Muted,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                letterSpacing = 1.4.sp,
                            )
                            Chip(
                                text = (acc?.plan ?: "Sin plan").uppercase(),
                                color = if (hasPlan) VpnMaxColors.Ice else VpnMaxColors.Faint,
                            )
                        }

                        Spacer(Modifier.height(10.dp))

                        Row(verticalAlignment = Alignment.Bottom) {
                            Text(
                                text = when {
                                    unlimited -> "∞"
                                    remaining != null -> formatGb(remaining)
                                    else -> "—"
                                },
                                color = VpnMaxColors.Text,
                                fontSize = 40.sp,
                                fontWeight = FontWeight.Black,
                                fontFamily = VpnMaxMono,
                                letterSpacing = (-1).sp,
                            )
                            if (!unlimited) {
                                Text(
                                    text = "GB",
                                    color = VpnMaxColors.Muted,
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(start = 8.dp, bottom = 8.dp),
                                )
                            } else {
                                Text(
                                    text = "Ilimitado",
                                    color = VpnMaxColors.Muted,
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(start = 10.dp, bottom = 8.dp),
                                )
                            }
                        }

                        Spacer(Modifier.height(14.dp))
                        QuotaGauge(remaining = fractionLeft, color = gaugeColor)
                        Spacer(Modifier.height(12.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                text = when {
                                    unlimited -> "Sin cuota"
                                    acc?.usedGb != null -> "Usado ${formatGb(acc.usedGb ?: 0.0)} de $total GB"
                                    else -> ""
                                },
                                color = VpnMaxColors.Muted,
                                fontSize = 12.sp,
                            )
                            if (expiryText != null) {
                                Text(
                                    text = expiryText,
                                    color = expiryColor,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                )
                            }
                        }
                    }
                }
            }
        }

        // ---------------------------------------------------------------- aviso
        AnimatedVisibility(
            visible = message != null,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(top = 68.dp, start = 20.dp, end = 20.dp),
            enter = fadeIn(tween(200)) + slideInVertically(tween(260)) { -it / 2 },
            exit = fadeOut(tween(200)) + slideOutVertically(tween(200)) { -it / 2 },
        ) {
            val shape = RoundedCornerShape(16.dp)
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(shape)
                    .background(VpnMaxColors.PanelHi)
                    .border(1.dp, VpnMaxColors.Line, shape)
                    .clickable { message = null }
                    .padding(horizontal = 16.dp, vertical = 12.dp),
            ) {
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .background(VpnMaxColors.Amber, CircleShape),
                )
                Text(
                    text = lastMessage,
                    color = VpnMaxColors.Text,
                    fontSize = 13.sp,
                    modifier = Modifier.padding(start = 12.dp),
                )
            }
        }

        // ---------------------------------------------------------- hoja de cuenta
        AnimatedVisibility(
            visible = showAccount,
            enter = fadeIn(tween(200)),
            exit = fadeOut(tween(200)),
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.62f))
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                    ) {
                        showAccount = false
                        confirmLogout = false
                    },
            )
        }
        AnimatedVisibility(
            visible = showAccount,
            modifier = Modifier.align(Alignment.BottomCenter),
            enter = slideInVertically(tween(320)) { it } + fadeIn(tween(200)),
            exit = slideOutVertically(tween(240)) { it } + fadeOut(tween(200)),
        ) {
            AccountSheet(
                account = acc,
                endpoint = awg?.endpointHost,
                exporting = exporting,
                confirmLogout = confirmLogout,
                onDownload = {
                    exporting = true
                    scope.launch {
                        try {
                            pendingProfile = withContext(Dispatchers.IO) { api.profile() }
                            saveProfile.launch("vpnmax-android.ovpn")
                        } catch (exc: Exception) {
                            message = describe(exc)
                        } finally {
                            exporting = false
                        }
                    }
                },
                onLogout = {
                    if (confirmLogout) {
                        tokenStore.clear()
                        onLogout()
                    } else {
                        confirmLogout = true
                    }
                },
            )
        }
    }
}

// ------------------------------------------------------------------ piezas

@Composable
private fun TopBar(initial: String, link: LinkState, onAccount: () -> Unit) {
    val dot = when (link) {
        LinkState.On -> VpnMaxColors.Signal
        LinkState.Connecting -> VpnMaxColors.Amber
        LinkState.Off -> VpnMaxColors.Faint
    }
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            LogoMark(markSize = 30.dp)
            Text(
                text = "VPN MAX",
                color = VpnMaxColors.Text,
                fontSize = 17.sp,
                fontWeight = FontWeight.Black,
                letterSpacing = 1.6.sp,
                modifier = Modifier.padding(start = 10.dp),
            )
        }
        Box(
            modifier = Modifier
                .size(44.dp)
                .clip(CircleShape)
                .background(VpnMaxColors.Panel)
                .border(1.dp, VpnMaxColors.Line, CircleShape)
                .clickable(onClickLabel = "Abrir cuenta", role = Role.Button) { onAccount() },
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = initial,
                color = VpnMaxColors.Text,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold,
            )
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(6.dp)
                    .size(10.dp)
                    .clip(CircleShape)
                    .background(dot)
                    .border(2.dp, VpnMaxColors.Ink, CircleShape),
            )
        }
    }
}

@Composable
private fun Metric(label: String, value: String, modifier: Modifier = Modifier) {
    Column(modifier) {
        Text(
            text = label,
            color = VpnMaxColors.Muted,
            fontSize = 10.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.3.sp,
        )
        Text(
            text = value,
            color = VpnMaxColors.Text,
            fontSize = 16.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = VpnMaxMono,
            modifier = Modifier.padding(top = 4.dp),
        )
    }
}

@Composable
private fun AccountSheet(
    account: Account?,
    endpoint: String?,
    exporting: Boolean,
    confirmLogout: Boolean,
    onDownload: () -> Unit,
    onLogout: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val shape = RoundedCornerShape(topStart = 30.dp, topEnd = 30.dp)
    Column(
        modifier = modifier
            .fillMaxWidth()
            .clip(shape)
            .background(VpnMaxColors.Panel)
            .border(1.dp, VpnMaxColors.Line, shape)
            // Evita que un toque en la hoja llegue al fondo y la cierre.
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
            ) {}
            .navigationBarsPadding()
            .padding(horizontal = 22.dp)
            .padding(top = 12.dp, bottom = 20.dp),
    ) {
        Box(
            modifier = Modifier
                .align(Alignment.CenterHorizontally)
                .size(width = 40.dp, height = 4.dp)
                .clip(CircleShape)
                .background(VpnMaxColors.Line),
        )
        Spacer(Modifier.height(20.dp))

        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(VpnMaxColors.PanelHi)
                    .border(1.dp, VpnMaxColors.Line, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = account?.email?.firstOrNull()?.uppercaseChar()?.toString() ?: "·",
                    color = VpnMaxColors.Signal,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Black,
                )
            }
            Column(modifier = Modifier.padding(start = 14.dp)) {
                Text(
                    text = account?.email ?: "Cargando cuenta…",
                    color = VpnMaxColors.Text,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    text = account?.plan ?: "Sin plan activo",
                    color = VpnMaxColors.Muted,
                    fontSize = 12.sp,
                    modifier = Modifier.padding(top = 2.dp),
                )
            }
        }

        Spacer(Modifier.height(14.dp))
        InfoRow("Vence", account?.expiresAt?.take(10) ?: "—")
        InfoRow("Dispositivos", "${account?.maxDevices ?: 0}")
        InfoRow("Servidor", endpoint ?: "—")
        InfoRow("Protocolo", "AmneziaWG · UDP 4443", last = true)

        Spacer(Modifier.height(18.dp))
        SignalButton(
            text = "Descargar perfil OpenVPN",
            tone = ButtonTone.Ghost,
            loading = exporting,
            onClick = onDownload,
        )
        Text(
            text = "Solo para usar la cuenta en un cliente de escritorio.",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
            modifier = Modifier.padding(top = 8.dp, start = 4.dp),
        )
        Spacer(Modifier.height(14.dp))
        SignalButton(
            text = if (confirmLogout) "Toca otra vez para cerrar sesión" else "Cerrar sesión",
            tone = ButtonTone.Coral,
            onClick = onLogout,
        )
    }
}

@Composable
private fun InfoRow(label: String, value: String, last: Boolean = false) {
    Column {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 13.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(text = label, color = VpnMaxColors.Muted, fontSize = 13.sp)
            Spacer(Modifier.width(16.dp))
            Text(
                text = value,
                color = VpnMaxColors.Text,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                fontFamily = VpnMaxMono,
            )
        }
        if (!last) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(1.dp)
                    .background(VpnMaxColors.LineSoft),
            )
        }
    }
}

// ------------------------------------------------------------------ utilidades

private fun daysLeft(expiresAt: String?): Long? {
    val day = expiresAt?.take(10) ?: return null
    return runCatching { ChronoUnit.DAYS.between(LocalDate.now(), LocalDate.parse(day)) }.getOrNull()
}

private fun formatGb(value: Double): String =
    if (value >= 10.0) "%.0f".format(value) else "%.2f".format(value)

private fun formatBytes(bytes: Long): String {
    val kb = 1024.0
    val mb = kb * 1024.0
    val gb = mb * 1024.0
    return when {
        bytes >= gb -> "%.2f GB".format(bytes / gb)
        bytes >= mb -> "%.1f MB".format(bytes / mb)
        bytes >= kb -> "%.0f KB".format(bytes / kb)
        else -> "$bytes B"
    }
}

private fun formatRate(bytesPerSecond: Long): String = formatBytes(bytesPerSecond) + "/s"

private fun formatElapsed(seconds: Long): String {
    val h = seconds / 3600
    val m = (seconds % 3600) / 60
    val s = seconds % 60
    return "%02d:%02d:%02d".format(h, m, s)
}

private fun describe(exc: Exception): String = when ((exc as? ApiException)?.status) {
    401 -> "Tu sesión caducó. Vuelve a entrar."
    402 -> "No hay plan activo: paga y el administrador lo activa."
    409 -> "Tu plan permite un dispositivo. Revoca el actual."
    429 -> "Demasiados intentos. Espera unos minutos."
    else -> "No se pudo conectar: " + (exc.message ?: "error de red")
}
