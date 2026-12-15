package cu.maxwell.vpnmax.ui.status

import android.app.Activity
import android.net.VpnService
import android.os.SystemClock
import android.util.Log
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
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.UserMessages
import cu.maxwell.vpnmax.core.util.Format
import cu.maxwell.vpnmax.core.vpn.AwgConfig
import cu.maxwell.vpnmax.core.vpn.AwgEngine
import cu.maxwell.vpnmax.ui.components.InkBackground
import cu.maxwell.vpnmax.ui.components.LinkState
import cu.maxwell.vpnmax.ui.components.LogoMark
import cu.maxwell.vpnmax.ui.components.PowerButton
import cu.maxwell.vpnmax.ui.components.qualityColor
import cu.maxwell.vpnmax.ui.components.rememberIsStarted
import cu.maxwell.vpnmax.ui.components.rememberPing
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val TAG = "VpnMax"

@Composable
fun StatusScreen(api: ApiClient, tokenStore: TokenStore, onLogout: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val engine = remember { AwgEngine(context) }
    val started = rememberIsStarted()
    val ping by rememberPing()

    var accountUi by remember { mutableStateOf<AccountUi>(AccountUi.Loading) }
    var notice by remember { mutableStateOf<Notice?>(null) }
    var lastNotice by remember { mutableStateOf(Notice("")) }
    var busy by remember { mutableStateOf(false) }
    var tunnelUp by remember { mutableStateOf(engine.refreshState().name == "UP") }
    var tunnelPort by remember { mutableStateOf<Int?>(null) }
    var showAccount by remember { mutableStateOf(false) }
    var confirmLogout by remember { mutableStateOf(false) }

    // Métricas en vivo del túnel.
    var downBps by remember { mutableLongStateOf(0L) }
    var upBps by remember { mutableLongStateOf(0L) }
    var sessionBytes by remember { mutableLongStateOf(0L) }
    var elapsedSec by remember { mutableLongStateOf(0L) }
    var connectedAt by remember { mutableLongStateOf(0L) }

    // Relojes: hora del servidor (cuenta atrás del plan) y edad de los datos mostrados.
    var serverNow by remember { mutableLongStateOf(api.serverNowMillis()) }
    var localNow by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    var settleTick by remember { mutableIntStateOf(0) }

    // ------------------------------------------------------------ acciones

    suspend fun loadAccount() {
        try {
            val account = withContext(Dispatchers.IO) { api.me() }
            accountUi = account.toUi(SystemClock.elapsedRealtime())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "no se pudo cargar la cuenta", e)
            // Un fallo puntual no debe borrar datos que ya se tenían.
            if (accountUi !is AccountUi.Ready) accountUi = AccountUi.Failed(UserMessages.forApi(e))
        }
    }

    fun startTunnel() {
        busy = true
        scope.launch {
            try {
                val raw = withContext(Dispatchers.IO) { api.amneziawgConfig() }
                tunnelPort = AwgConfig.parse(raw).endpointPort
                withContext(Dispatchers.IO) { engine.connect(raw) }
                tunnelUp = engine.refreshState().name == "UP"
                if (!tunnelUp) notice = Notice("El túnel no arrancó. Inténtalo de nuevo.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "no se pudo conectar", e)
                notice = Notice(UserMessages.forTunnel(e))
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
                // El servidor suma el consumo cada minuto: la cuota se vuelve a leer varias veces.
                settleTick++
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "no se pudo desconectar", e)
                notice = Notice("No se pudo desconectar. Inténtalo de nuevo.")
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
            notice = Notice("Android necesita tu permiso de VPN para conectar.", Tone.Warn)
        }
    }

    fun connectFlow() {
        val intent = VpnService.prepare(context)
        if (intent != null) {
            vpnPermission.launch(intent)
            return
        }
        startTunnel()
    }

    /** Motivo por el que NO tiene sentido conectar según lo último que dijo el backend. */
    fun blockReason(): String? {
        val account = accountUi as? AccountUi.Ready ?: return null
        return when {
            !account.hasPlan -> "No tienes un plan activo. Pide a tu administrador que lo active."
            account.outOfData -> "Se agotaron tus datos. Pide una recarga a tu administrador."
            else -> null
        }
    }

    fun toggle() {
        if (busy) return
        notice = null
        if (tunnelUp) {
            stopTunnel()
            return
        }
        if (blockReason() != null) {
            // Quizá lo acaban de renovar: se confirma con el servidor antes de negar.
            busy = true
            scope.launch {
                loadAccount()
                busy = false
                val reason = blockReason()
                if (reason != null) {
                    notice = Notice(reason, Tone.Warn)
                } else {
                    connectFlow()
                }
            }
            return
        }
        connectFlow()
    }

    // ------------------------------------------------------------- efectos

    // Cuenta: al abrir y cada vez que la app vuelve a primer plano.
    LaunchedEffect(started) {
        if (started) loadAccount()
    }

    // Relojes (cada 5 s, solo con la app a la vista).
    LaunchedEffect(started) {
        if (!started) return@LaunchedEffect
        while (true) {
            serverNow = api.serverNowMillis()
            localNow = SystemClock.elapsedRealtime()
            delay(5000)
        }
    }

    // Avisos: se muestran 5 s y se retiran solos.
    LaunchedEffect(notice) {
        val current = notice
        if (current != null) {
            lastNotice = current
            delay(5000)
            if (notice == current) notice = null
        }
    }

    // Si el plan vence con la app abierta, se confirma con el backend.
    val readyNow = accountUi as? AccountUi.Ready
    val expiredNow = readyNow?.expiresAt?.let { it.toEpochMilli() <= serverNow } == true
    LaunchedEffect(expiredNow) {
        if (expiredNow) loadAccount()
    }

    // Tras desconectar: el servidor suma el consumo cada 60 s, así que se relee a los
    // ~2 s, ~32 s y ~65 s para que la tarjeta converja al valor real.
    LaunchedEffect(settleTick) {
        if (settleTick == 0) return@LaunchedEffect
        for (wait in longArrayOf(2_000L, 30_000L, 33_000L)) {
            delay(wait)
            loadAccount()
        }
    }

    // Instante de conexión (el cronómetro no se reinicia al pasar a segundo plano).
    LaunchedEffect(tunnelUp) {
        if (!tunnelUp) {
            downBps = 0L
            upBps = 0L
            sessionBytes = 0L
            elapsedSec = 0L
            connectedAt = 0L
        } else if (connectedAt == 0L) {
            connectedAt = SystemClock.elapsedRealtime()
        }
    }

    // Lectura de tráfico cada segundo mientras el túnel está arriba y la app a la vista.
    LaunchedEffect(tunnelUp, started) {
        if (!tunnelUp || !started) return@LaunchedEffect
        var lastRx = -1L
        var lastTx = -1L
        var nextRefreshAt = 30L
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
            if (connectedAt == 0L) connectedAt = SystemClock.elapsedRealtime()
            elapsedSec = (SystemClock.elapsedRealtime() - connectedAt) / 1000L
            // Cada 30 s se actualiza la cuota restante.
            if (elapsedSec >= nextRefreshAt) {
                nextRefreshAt = elapsedSec + 30L
                launch { loadAccount() }
            }
            delay(1000)
        }
    }

    BackHandler(enabled = showAccount) {
        showAccount = false
        confirmLogout = false
    }

    // ------------------------------------------------------------ derivados
    val link = when {
        busy -> LinkState.Connecting
        tunnelUp -> LinkState.On
        else -> LinkState.Off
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
        LinkState.On -> Format.elapsed(elapsedSec)
        LinkState.Connecting -> if (tunnelUp) "Cerrando el túnel" else "Estableciendo túnel cifrado"
        LinkState.Off -> when {
            readyNow != null && !readyNow.hasPlan -> "No tienes un plan activo"
            readyNow != null && readyNow.outOfData -> "Se agotaron tus datos"
            else -> "Toca el botón para conectar"
        }
    }
    val initial = readyNow?.email?.firstOrNull()?.uppercaseChar()?.toString() ?: "·"
    val ageSeconds = readyNow?.let { ((localNow - it.fetchedAt) / 1000L).coerceAtLeast(0L) } ?: 0L

    Box(modifier = Modifier.fillMaxSize()) {
        InkBackground(glow = glow, focusY = 0.27f)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(top = 12.dp, bottom = 20.dp),
        ) {
            TopBar(initial = initial, link = link) { showAccount = true }

            // ---------------------------------------------------------- héroe
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 14.dp, bottom = 22.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                PowerButton(
                    state = link,
                    enabled = !busy,
                    onClick = { toggle() },
                    sonarTick = ping.sequence,
                    sonarColor = qualityColor(ping.quality),
                    sonarActive = ping.lastReplied,
                )
                Spacer(Modifier.height(18.dp))
                Crossfade(targetState = headline, label = "headline") { text ->
                    Text(
                        text = text,
                        color = VpnMaxColors.Text,
                        fontSize = 30.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = (-0.6).sp,
                    )
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    text = subline,
                    color = if (link == LinkState.On) VpnMaxColors.Signal else VpnMaxColors.Muted,
                    fontSize = if (link == LinkState.On) 16.sp else 14.sp,
                    fontFamily = if (link == LinkState.On) VpnMaxMono else FontFamily.Default,
                    fontWeight = if (link == LinkState.On) FontWeight.Bold else FontWeight.Normal,
                    textAlign = TextAlign.Center,
                )
                Spacer(Modifier.height(16.dp))
                ServerPill(ping)
            }

            // ------------------------------------------- tráfico, cuenta y ping
            AnimatedVisibility(
                visible = link == LinkState.On,
                enter = fadeIn() + expandVertically(),
                exit = fadeOut() + shrinkVertically(),
            ) {
                Column {
                    TrafficCard(downBps = downBps, upBps = upBps, sessionBytes = sessionBytes)
                    Spacer(Modifier.height(12.dp))
                }
            }

            Reveal(delayMillis = 0) {
                DataCard(
                    ui = accountUi,
                    nowMillis = serverNow,
                    ageSeconds = ageSeconds,
                    connected = tunnelUp,
                    onRetry = {
                        accountUi = AccountUi.Loading
                        scope.launch { loadAccount() }
                    },
                )
            }
            Spacer(Modifier.height(12.dp))
            Reveal(delayMillis = 120) {
                PingCard(ping = ping)
            }
        }

        // ---------------------------------------------------------------- aviso
        AnimatedVisibility(
            visible = notice != null,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .statusBarsPadding()
                .padding(top = 68.dp, start = 20.dp, end = 20.dp),
            enter = fadeIn(tween(200)) + slideInVertically(tween(260)) { -it / 2 },
            exit = fadeOut(tween(200)) + slideOutVertically(tween(200)) { -it / 2 },
        ) {
            NoticeBanner(notice = lastNotice, onDismiss = { notice = null })
        }

        // ---------------------------------------------------- hoja de cuenta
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
                email = readyNow?.email,
                ui = accountUi,
                ping = ping,
                tunnelPort = tunnelPort,
                confirmLogout = confirmLogout,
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
