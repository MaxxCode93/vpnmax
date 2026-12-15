package cu.maxwell.vpnmax.ui.components

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import cu.maxwell.vpnmax.core.network.PingQuality
import cu.maxwell.vpnmax.core.network.PingResult
import cu.maxwell.vpnmax.core.network.PingSnapshot
import cu.maxwell.vpnmax.core.network.PingWindow
import cu.maxwell.vpnmax.core.network.TcpPing
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext

/** Intervalo entre mediciones de ping mientras la pantalla está a la vista. */
private const val PING_INTERVAL_MS = 2500L

/** `true` mientras la app está visible; permite pausar trabajo periódico en segundo plano. */
@Composable
fun rememberIsStarted(): Boolean {
    val owner = LocalLifecycleOwner.current
    var started by remember {
        mutableStateOf(owner.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED))
    }
    DisposableEffect(owner) {
        val observer = LifecycleEventObserver { _, _ ->
            started = owner.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
        }
        owner.lifecycle.addObserver(observer)
        onDispose { owner.lifecycle.removeObserver(observer) }
    }
    return started
}

/**
 * Ping continuo al servidor mientras la app está a la vista. Se pausa en segundo
 * plano (cero batería) y arranca con la ventana limpia al volver, para que las
 * cifras reflejen la red de ahora y no la de hace un rato.
 */
@Composable
fun rememberPing(): State<PingSnapshot> {
    val context = LocalContext.current.applicationContext
    val started = rememberIsStarted()
    val snapshot = remember { mutableStateOf(PingSnapshot()) }
    val window = remember { PingWindow() }

    LaunchedEffect(started) {
        if (!started) return@LaunchedEffect
        val prober = TcpPing(context)
        window.clear()
        while (isActive) {
            val result: PingResult = withContext(Dispatchers.IO) { prober.probe() }
            window.record(result)
            snapshot.value = window.snapshot()
            delay(PING_INTERVAL_MS)
        }
    }
    return snapshot
}

fun qualityColor(quality: PingQuality): Color = when (quality) {
    PingQuality.Excellent -> VpnMaxColors.Signal
    PingQuality.Good -> VpnMaxColors.Ice
    PingQuality.Fair -> VpnMaxColors.Amber
    PingQuality.Poor, PingQuality.Down -> VpnMaxColors.Coral
    PingQuality.Measuring -> VpnMaxColors.Faint
}

fun qualityLabel(quality: PingQuality): String = when (quality) {
    PingQuality.Excellent -> "Excelente"
    PingQuality.Good -> "Buena"
    PingQuality.Fair -> "Regular"
    PingQuality.Poor -> "Mala"
    PingQuality.Down -> "Sin respuesta"
    PingQuality.Measuring -> "Midiendo…"
}
