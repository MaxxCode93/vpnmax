package cu.maxwell.vpnmax.ui.status

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.net.VpnService
import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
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
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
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
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import cu.maxwell.vpnmax.BuildConfig
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.AppVersionInfo
import cu.maxwell.vpnmax.core.network.PaymentOptions
import cu.maxwell.vpnmax.core.network.Purchase
import cu.maxwell.vpnmax.core.network.UserMessages
import cu.maxwell.vpnmax.core.util.Format
import cu.maxwell.vpnmax.core.vpn.ProtocolStore
import cu.maxwell.vpnmax.core.vpn.VpnConsentRequired
import cu.maxwell.vpnmax.core.vpn.VpnEngines
import cu.maxwell.vpnmax.core.vpn.VpnProtocol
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
    // Modo de conexión: lo elegido por el usuario, siempre limitado a lo que el servidor ofrece ahora.
    var chosenProtocol by remember { mutableStateOf(ProtocolStore.get(context)) }
    var availableProtocols by remember { mutableStateOf(listOf(VpnProtocol.DEFAULT)) }
    val protocol = chosenProtocol.takeIf { it in availableProtocols } ?: VpnProtocol.DEFAULT
    val engine = remember(protocol) { VpnEngines.forProtocol(context, protocol) }
    val engineUp by engine.isUp.collectAsState()
    val started = rememberIsStarted()
    val ping by rememberPing()

    var accountUi by remember { mutableStateOf<AccountUi>(AccountUi.Loading) }
    var notice by remember { mutableStateOf<Notice?>(null) }
    var lastNotice by remember { mutableStateOf(Notice("")) }
    var busy by remember { mutableStateOf(false) }
    var tunnelUp by remember { mutableStateOf(engine.isRunning()) }
    var showAbout by remember { mutableStateOf(false) }
    var showAccount by remember { mutableStateOf(false) }
    var confirmLogout by remember { mutableStateOf(false) }
    var updateInfo by remember { mutableStateOf<AppVersionInfo?>(null) }
    var dismissUpdateBanner by remember { mutableStateOf(false) }

    // Compra de planes.
    var showPlans by remember { mutableStateOf(false) }
    var plansUi by remember { mutableStateOf<PlansUi>(PlansUi.Loading) }
    var selectedPlan by remember { mutableStateOf<Int?>(null) }
    var contact by remember { mutableStateOf("") }
    var paymentOptions by remember { mutableStateOf<PaymentOptions?>(null) }
    var paymentMethod by remember { mutableStateOf("bandec") }
    var paymentRef by remember { mutableStateOf("") }
    var proofBytes by remember { mutableStateOf<ByteArray?>(null) }
    var proofMime by remember { mutableStateOf("image/jpeg") }
    var proofName by remember { mutableStateOf<String?>(null) }

    val pickProofLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent(),
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        try {
            val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
            if (mime !in listOf("image/jpeg", "image/jpg", "image/png", "image/webp")) {
                notice = Notice("Formato no válido. Usa JPG, PNG o WEBP.", Tone.Warn)
                return@rememberLauncherForActivityResult
            }
            val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            if (bytes == null || bytes.isEmpty()) {
                notice = Notice("No se pudo leer la imagen.", Tone.Warn)
                return@rememberLauncherForActivityResult
            }
            if (bytes.size > 5 * 1024 * 1024) {
                notice = Notice("La captura supera el límite de 5 MB.", Tone.Warn)
                return@rememberLauncherForActivityResult
            }
            proofBytes = bytes
            proofMime = if (mime == "image/jpg") "image/jpeg" else mime
            proofName = uri.lastPathSegment?.substringAfterLast('/') ?: "captura.jpg"
        } catch (_: Exception) {
            notice = Notice("No se pudo abrir la imagen seleccionada.", Tone.Warn)
        }
    }
    var shopBusy by remember { mutableStateOf(false) }
    var lastPendingId by remember { mutableStateOf<Int?>(null) }

    // Métricas en vivo del túnel.
    var downBps by remember { mutableLongStateOf(0L) }
    var upBps by remember { mutableLongStateOf(0L) }
    var sessionBytes by remember { mutableLongStateOf(0L) }
    var elapsedSec by remember { mutableLongStateOf(0L) }
    var connectedAt by remember { mutableLongStateOf(0L) }
    // (bajada, subida) en B/s de los últimos segundos, para la gráfica del mosaico de tráfico.
    var trafficHistory by remember { mutableStateOf(emptyList<Pair<Long, Long>>()) }
    // Algunos modos (IKEv2 del sistema) no permiten leer el tráfico: entonces no se muestra el mosaico.
    var trafficKnown by remember { mutableStateOf(false) }

    // Relojes: hora del servidor (cuenta atrás del plan) y edad de los datos mostrados.
    var serverNow by remember { mutableLongStateOf(api.serverNowMillis()) }
    var localNow by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    var settleTick by remember { mutableIntStateOf(0) }

    // ------------------------------------------------------------ acciones

    suspend fun loadAccount() {
        try {
            val account = withContext(Dispatchers.IO) { api.me() }
            accountUi = account.toUi(SystemClock.elapsedRealtime())

            // Si la solicitud pendiente se resolvió, se avisa del resultado.
            val before = lastPendingId
            val now = account.pendingPurchase?.id
            lastPendingId = now
            if (before != null && now == null) {
                val result = runCatching {
                    withContext(Dispatchers.IO) { api.purchases().firstOrNull { it.id == before } }
                }.getOrNull()
                when (result?.status) {
                    "approved" -> notice = Notice("¡Tu plan ya está activo!", Tone.Ok)
                    "rejected" -> notice = Notice(
                        "Solicitud rechazada" + (result.adminNote?.let { ": $it" } ?: "."),
                        Tone.Warn,
                    )
                }
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "no se pudo cargar la cuenta", e)
            // Un fallo puntual no debe borrar datos que ya se tenían.
            if (accountUi !is AccountUi.Ready) accountUi = AccountUi.Failed(UserMessages.forApi(e))
        }
    }

    suspend fun loadPlans() {
        plansUi = PlansUi.Loading
        plansUi = try {
            val list = withContext(Dispatchers.IO) { api.plans() }
            val opts = runCatching { withContext(Dispatchers.IO) { api.paymentOptions() } }.getOrNull()
            if (opts != null) {
                paymentOptions = opts
                val firstMethod = opts.accounts.firstOrNull()?.method
                if (firstMethod != null && opts.accounts.none { it.method == paymentMethod }) {
                    paymentMethod = firstMethod
                }
            }
            if (selectedPlan?.let { sel -> list.none { it.id == sel } } == true) selectedPlan = null
            PlansUi.Ready(list)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            PlansUi.Failed(UserMessages.forApi(e))
        }
    }

    fun requestPlan() {
        val id = selectedPlan ?: return
        val bytes = proofBytes
        if (paymentRef.trim().length < 3) {
            notice = Notice("Escribe la referencia o número emisor.", Tone.Warn)
            return
        }
        if (bytes == null) {
            notice = Notice("Adjunta la captura del SMS de confirmación.", Tone.Warn)
            return
        }
        if (shopBusy) return
        shopBusy = true
        scope.launch {
            try {
                withContext(Dispatchers.IO) {
                    api.requestPurchaseWithProof(
                        planId = id,
                        paymentMethod = paymentMethod,
                        paymentRef = paymentRef,
                        contact = contact,
                        proofBytes = bytes,
                        proofMime = proofMime,
                        proofFilename = proofName ?: "captura.jpg",
                    )
                }
                paymentRef = ""
                proofBytes = null
                proofName = null
                notice = Notice("Solicitud y captura enviadas.", Tone.Ok)
                loadAccount()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                notice = Notice(UserMessages.forPurchase(e), Tone.Warn)
                // Un 409 significa que ya había una pendiente: se muestra.
                if ((e as? cu.maxwell.vpnmax.core.network.ApiException)?.status == 409) loadAccount()
            } finally {
                shopBusy = false
            }
        }
    }

    fun cancelRequest(purchase: Purchase) {
        if (shopBusy) return
        shopBusy = true
        scope.launch {
            try {
                withContext(Dispatchers.IO) { api.cancelPurchase(purchase.id) }
                lastPendingId = null
                notice = Notice("Solicitud cancelada.", Tone.Info)
                loadAccount()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                notice = Notice(UserMessages.forPurchase(e), Tone.Warn)
                loadAccount()
            } finally {
                shopBusy = false
            }
        }
    }

    // Motores del sistema (IKEv2) piden su propio permiso: se guarda la config ya descargada para
    // reintentar con ella cuando el usuario acepte, sin pedirla otra vez al servidor.
    var pendingRaw by remember { mutableStateOf<String?>(null) }
    var consentIntent by remember { mutableStateOf<Intent?>(null) }

    fun startTunnel(downloaded: String? = null) {
        busy = true
        scope.launch {
            var raw = downloaded
            try {
                raw = raw ?: withContext(Dispatchers.IO) { api.connectionConfig(protocol) }
                val config = raw
                withContext(Dispatchers.IO) { engine.connect(config) }
                tunnelUp = engine.isRunning()
                if (!tunnelUp) notice = Notice("El túnel no arrancó. Inténtalo de nuevo.")
            } catch (e: CancellationException) {
                throw e
            } catch (e: VpnConsentRequired) {
                pendingRaw = raw
                consentIntent = e.intent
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
                tunnelUp = engine.isRunning()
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

    val systemConsent = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        val raw = pendingRaw
        pendingRaw = null
        if (result.resultCode == Activity.RESULT_OK && raw != null) {
            startTunnel(raw)
        } else {
            notice = Notice("Android necesita tu permiso de VPN para conectar.", Tone.Warn)
        }
    }

    LaunchedEffect(consentIntent) {
        val intent = consentIntent ?: return@LaunchedEffect
        consentIntent = null
        systemConsent.launch(intent)
    }

    // Android 13+: sin este permiso la notificación persistente (con el botón "Detener")
    // no se ve, aunque la VPN funcione. Se pide una vez al abrir; si se rechaza, no se insiste.
    val notificationPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission(),
    ) { /* sin acción: la VPN funciona igual */ }

    fun connectFlow() {
        // IKEv2 es una VPN del sistema: pide su permiso al armar el perfil, no con VpnService.prepare.
        if (protocol == VpnProtocol.IKEV2) {
            startTunnel()
            return
        }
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
            !account.hasPlan -> "No tienes un plan activo. Elige uno para conectar."
            account.outOfData -> "Se agotaron tus datos. Toca RENOVAR para pedir más."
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

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
            PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    // El túnel también puede caer desde fuera de la pantalla (botón "Detener" de la
    // notificación): la interfaz sigue al motor y vuelve a leer la cuota como al desconectar.
    LaunchedEffect(engineUp) {
        if (engineUp == tunnelUp) return@LaunchedEffect
        val stoppedOutside = !engineUp && !busy
        tunnelUp = engineUp
        if (stoppedOutside) settleTick++
    }

    // Cuenta: al abrir y cada vez que la app vuelve a primer plano.
    LaunchedEffect(started) {
        if (started) loadAccount()
    }

    // Modos de conexión que el servidor ofrece. Si falla, se queda lo que había (solo el modo por defecto).
    LaunchedEffect(started) {
        if (!started) return@LaunchedEffect
        try {
            val ids = withContext(Dispatchers.IO) { api.protocols() }
            val list = ids.mapNotNull { VpnProtocol.fromId(it) }
            // Un modo que este teléfono no soporta (IKEv2 en Android < 11) no se ofrece aunque el servidor lo tenga.
            availableProtocols = list.filter { it.isSupported(context) }.ifEmpty { listOf(VpnProtocol.DEFAULT) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "no se pudo leer la lista de modos", e)
        }
    }

    val ready0 = accountUi as? AccountUi.Ready
    val pending = ready0?.pendingPurchase
    val plansMode = ready0?.let { !it.hasPlan || showPlans } == true

    // Catálogo: se carga al entrar en la pantalla de compra.
    LaunchedEffect(plansMode, started) {
        if (plansMode && started && plansUi !is PlansUi.Ready) loadPlans()
    }

    // Con una solicitud en espera se consulta al servidor cada 15 s para ver si ya la resolvieron.
    LaunchedEffect(pending?.id, started) {
        if (pending == null || !started) return@LaunchedEffect
        while (true) {
            delay(15_000)
            loadAccount()
        }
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
            trafficHistory = emptyList()
            trafficKnown = false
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
                trafficKnown = true
                if (lastRx >= 0L) {
                    downBps = (traffic.first - lastRx).coerceAtLeast(0L)
                    upBps = (traffic.second - lastTx).coerceAtLeast(0L)
                    trafficHistory = (trafficHistory + (downBps to upBps)).takeLast(TRAFFIC_SLOTS)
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

    LaunchedEffect(Unit) {
        val info = runCatching { withContext(Dispatchers.IO) { api.fetchAppVersion() } }.getOrNull()
        if (info != null && info.latestVersionCode > BuildConfig.VERSION_CODE && info.apkDownloadUrl.isNotBlank()) {
            updateInfo = info
        }
    }

    BackHandler(enabled = showAbout || showAccount || showPlans) {
        if (showAbout) {
            showAbout = false
        } else if (showAccount) {
            showAccount = false
            confirmLogout = false
        } else {
            showPlans = false
        }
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
        LinkState.On -> "Conectado"
        LinkState.Connecting -> if (tunnelUp) "Desconectando…" else "Conectando…"
        LinkState.Off -> "Desconectado"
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
        InkBackground(glow = if (plansMode) VpnMaxColors.Amber else glow, focusY = 0.27f)

        // Todo cabe en pantalla: sin scroll. El héroe toma el espacio que sobra.
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp)
                .padding(top = 10.dp, bottom = 14.dp),
        ) {
            TopBar(
                initial = initial,
                link = link,
                onAbout = { showAbout = true },
                onAccount = { showAccount = true },
            )
            val pendingUpdate = updateInfo
            val mandatoryUpdate = pendingUpdate != null && BuildConfig.VERSION_CODE < pendingUpdate.minSupportedVersionCode
            if (pendingUpdate != null && !mandatoryUpdate && !dismissUpdateBanner) {
                Spacer(Modifier.height(8.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(VpnMaxColors.PanelHi)
                        .border(1.dp, VpnMaxColors.Ice.copy(alpha = 0.45f), RoundedCornerShape(14.dp))
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Nueva versión ${pendingUpdate.latestVersionName} disponible",
                            color = VpnMaxColors.Ice,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                        if (pendingUpdate.releaseNotes.isNotBlank()) {
                            Text(
                                text = pendingUpdate.releaseNotes,
                                color = VpnMaxColors.Muted,
                                fontSize = 11.sp,
                                maxLines = 2,
                            )
                        }
                    }
                    TextButton(
                        onClick = {
                            runCatching {
                                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pendingUpdate.apkDownloadUrl)))
                            }
                        },
                    ) {
                        Text("Actualizar", color = VpnMaxColors.Signal, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                    Text(
                        text = "✕",
                        color = VpnMaxColors.Muted,
                        fontSize = 13.sp,
                        modifier = Modifier
                            .clickable { dismissUpdateBanner = true }
                            .padding(4.dp),
                    )
                }
            }
            if (pendingUpdate != null && mandatoryUpdate) {
                AlertDialog(
                    onDismissRequest = {},
                    containerColor = VpnMaxColors.Panel,
                    titleContentColor = VpnMaxColors.Text,
                    textContentColor = VpnMaxColors.Muted,
                    title = { Text("Actualización requerida (${pendingUpdate.latestVersionName})", fontWeight = FontWeight.Bold) },
                    text = {
                        Text(
                            pendingUpdate.releaseNotes.ifBlank {
                                "Tu versión actual de VPN Max ya no es compatible. Descarga e instala el nuevo APK para continuar."
                            },
                        )
                    },
                    confirmButton = {
                        Button(
                            onClick = {
                                runCatching {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(pendingUpdate.apkDownloadUrl)))
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = VpnMaxColors.Signal,
                                contentColor = VpnMaxColors.OnSignal,
                            ),
                        ) {
                            Text("Descargar APK", fontWeight = FontWeight.Bold)
                        }
                    },
                )
            }
            Spacer(Modifier.height(8.dp))

            // El orden importa: `ready0 != null` primero permite el smart cast y
            // evita la condición redundante (plansMode ya implica que no es null).
            if (ready0 != null && plansMode) {
                // ------------------------------------------------ comprar plan
                Crossfade(
                    targetState = pending?.id,
                    label = "shop",
                    modifier = Modifier.weight(1f),
                ) { pendingId ->
                    if (pendingId != null && pending != null) {
                        PendingPanel(
                            purchase = pending,
                            email = ready0.email,
                            whatsappAdmins = paymentOptions?.whatsappAdmins.orEmpty(),
                            sentAgoSeconds = secondsSince(pending.createdAt, serverNow),
                            busy = shopBusy,
                            onRefresh = { scope.launch { loadAccount() } },
                            onCancel = { cancelRequest(pending) },
                            onBack = if (ready0.hasPlan) ({ showPlans = false }) else null,
                        )
                    } else {
                        PlansPanel(
                            plans = plansUi,
                            renewing = ready0.hasPlan,
                            selectedId = selectedPlan,
                            onSelect = { selectedPlan = it },
                            paymentOptions = paymentOptions,
                            paymentMethod = paymentMethod,
                            onPaymentMethod = { paymentMethod = it },
                            paymentRef = paymentRef,
                            onPaymentRef = { paymentRef = it },
                            proofName = proofName,
                            hasProof = proofBytes != null,
                            onPickProof = { pickProofLauncher.launch("image/*") },
                            contact = contact,
                            onContact = { contact = it },
                            email = ready0.email,
                            busy = shopBusy,
                            onRequest = { requestPlan() },
                            onRetry = { scope.launch { loadPlans() } },
                            onBack = if (ready0.hasPlan) ({ showPlans = false }) else null,
                        )
                    }
                }
            } else {
                // ---------------------------------------------------- héroe
                BoxWithConstraints(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth(),
                    contentAlignment = Alignment.Center,
                ) {
                    // Altura que queda tras el titular y el subtítulo (~76 dp) y, si lo hay, el selector.
                    val showSelector = availableProtocols.size > 1
                    val button = (maxHeight - 76.dp - if (showSelector) 44.dp else 0.dp).coerceIn(150.dp, 236.dp)
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(
                            modifier = Modifier.size(button),
                            contentAlignment = Alignment.Center,
                        ) {
                            // El botón se dibuja a 236 dp y se escala, sin tocar su lógica.
                            PowerButton(
                                state = link,
                                enabled = !busy,
                                onClick = { toggle() },
                                modifier = Modifier
                                    .requiredSize(236.dp)
                                    .scale(button.value / 236f),
                                sonarTick = ping.sequence,
                                sonarColor = qualityColor(ping.quality),
                                sonarActive = ping.lastReplied,
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        Crossfade(targetState = headline, label = "headline") { text ->
                            Text(
                                text = text,
                                color = VpnMaxColors.Text,
                                fontSize = 28.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = (-0.6).sp,
                            )
                        }
                        Text(
                            text = subline,
                            color = if (link == LinkState.On) VpnMaxColors.Signal else VpnMaxColors.Muted,
                            fontSize = if (link == LinkState.On) 16.sp else 13.sp,
                            fontFamily = if (link == LinkState.On) VpnMaxMono else FontFamily.Default,
                            fontWeight = if (link == LinkState.On) FontWeight.Bold else FontWeight.Normal,
                            textAlign = TextAlign.Center,
                            maxLines = 1,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                        if (showSelector) {
                            ProtocolSelector(
                                options = availableProtocols,
                                selected = protocol,
                                enabled = !tunnelUp && !busy,
                                onSelect = {
                                    chosenProtocol = it
                                    ProtocolStore.set(context, it)
                                },
                                modifier = Modifier.padding(top = 10.dp),
                            )
                        }
                    }
                }

                // ----------------------------------- cuenta, ping y enlace
                if (pending != null) {
                    PendingStrip(plan = pending.plan, onClick = { showPlans = true })
                    Spacer(Modifier.height(8.dp))
                }
                CompactDataCard(
                    ui = accountUi,
                    nowMillis = serverNow,
                    ageSeconds = ageSeconds,
                    connected = tunnelUp,
                    onRetry = {
                        accountUi = AccountUi.Loading
                        scope.launch { loadAccount() }
                    },
                    onBuy = { showPlans = true },
                )
                Spacer(Modifier.height(10.dp))
                // Misma altura para los dos mosaicos; con el túnel caído el ping ocupa todo el ancho.
                Row(
                    modifier = Modifier.height(IntrinsicSize.Min),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    PingTile(ping = ping, modifier = Modifier.weight(1f).fillMaxHeight())
                    if (link == LinkState.On && trafficKnown) {
                        TrafficTile(
                            downBps = downBps,
                            upBps = upBps,
                            sessionBytes = sessionBytes,
                            history = trafficHistory,
                            modifier = Modifier.weight(1f).fillMaxHeight(),
                        )
                    }
                }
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

        // ------------------------------------------------------- acerca de
        AnimatedVisibility(
            visible = showAbout,
            enter = fadeIn(tween(260)) + scaleIn(tween(360), initialScale = 0.92f),
            exit = fadeOut(tween(200)) + scaleOut(tween(220), targetScale = 0.96f),
        ) {
            AboutModal(onClose = { showAbout = false })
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
                nowMillis = serverNow,
                confirmLogout = confirmLogout,
                onBuy = {
                    showAccount = false
                    confirmLogout = false
                    showPlans = true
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
private fun TopBar(initial: String, link: LinkState, onAbout: () -> Unit, onAccount: () -> Unit) {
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
        Row(verticalAlignment = Alignment.CenterVertically) {
            // Acerca de: una "i" dibujada, a la izquierda del perfil.
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .background(VpnMaxColors.Panel)
                    .border(1.dp, VpnMaxColors.Line, CircleShape)
                    .clickable(onClickLabel = "Acerca de", role = Role.Button) { onAbout() },
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = "i",
                    color = VpnMaxColors.Signal,
                    fontSize = 19.sp,
                    fontWeight = FontWeight.Black,
                    fontFamily = FontFamily.Serif,
                )
            }
            Spacer(Modifier.width(10.dp))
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
}
