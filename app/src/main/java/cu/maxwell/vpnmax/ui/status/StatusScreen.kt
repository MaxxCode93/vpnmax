package cu.maxwell.vpnmax.ui.status

import android.app.Activity
import android.net.VpnService
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.Account
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.ApiException
import cu.maxwell.vpnmax.core.vpn.AwgConfig
import cu.maxwell.vpnmax.core.vpn.AwgEngine
import cu.maxwell.vpnmax.ui.components.AuroraBackground
import cu.maxwell.vpnmax.ui.components.GlassCard
import cu.maxwell.vpnmax.ui.components.GradientButton
import cu.maxwell.vpnmax.ui.components.QuotaRing
import cu.maxwell.vpnmax.ui.components.StateOrb
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun StatusScreen(api: ApiClient, tokenStore: TokenStore, onLogout: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val engine = remember { AwgEngine(context) }

    var account by remember { mutableStateOf<Account?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var tunnelUp by remember { mutableStateOf(engine.refreshState().name == "UP") }
    var awg by remember { mutableStateOf<AwgConfig?>(null) }
    var pendingProfile by remember { mutableStateOf<String?>(null) }

    val saveProfile = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/x-openvpn-profile"),
    ) { uri ->
        val content = pendingProfile
        pendingProfile = null
        if (uri != null && content != null) {
            runCatching {
                context.contentResolver.openOutputStream(uri)?.use { it.write(content.toByteArray()) }
            }.onSuccess { message = "perfil guardado, impórtalo en tu cliente OpenVPN" }
                .onFailure { message = "no se pudo guardar el perfil" }
        }
    }

    val vpnPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result -> tunnelUp = result.resultCode == Activity.RESULT_OK }

    fun toggle() {
        message = null
        if (tunnelUp) {
            busy = true
            scope.launch {
                try {
                    withContext(Dispatchers.IO) { engine.disconnect() }
                    tunnelUp = engine.refreshState().name == "UP"
                    message = "túnel desconectado"
                } catch (exc: Exception) {
                    message = "no se pudo desconectar: ${exc.message}"
                } finally {
                    busy = false
                }
            }
            return
        }

        val intent = VpnService.prepare(context)
        if (intent != null) {
            vpnPermission.launch(intent)
            message = "acepta el permiso de VPN de Android"
            return
        }

        busy = true
        scope.launch {
            try {
                val raw = withContext(Dispatchers.IO) { api.amneziawgConfig() }
                awg = AwgConfig.parse(raw)
                withContext(Dispatchers.IO) { engine.connect(raw) }
                tunnelUp = engine.refreshState().name == "UP"
                message = if (tunnelUp) {
                    "conectado · ${engine.statistics()}"
                } else {
                    "el túnel no arrancó, revisa el log"
                }
            } catch (exc: Exception) {
                message = "no se pudo conectar: ${exc.message}"
            } finally {
                busy = false
            }
        }
    }

    LaunchedEffect(Unit) {
        try {
            account = withContext(Dispatchers.IO) { api.me() }
        } catch (exc: Exception) {
            message = describe(exc)
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        AuroraBackground()
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 24.dp)
                .padding(top = 48.dp, bottom = 26.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            // --------------------------------------------------------- cabecera
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(8.dp)
                                .background(VpnMaxColors.Mint, CircleShape),
                        )
                        Text(
                            text = "VPN MAX",
                            color = VpnMaxColors.Text,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = 1.4.sp,
                            modifier = Modifier.padding(start = 8.dp),
                        )
                    }
                    Text(
                        text = account?.email ?: "cargando cuenta…",
                        color = VpnMaxColors.Muted,
                        fontSize = 12.sp,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
                Text(
                    text = "salir",
                    color = VpnMaxColors.Muted,
                    fontSize = 12.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .clickable {
                            tokenStore.clear()
                            onLogout()
                        }
                        .padding(horizontal = 10.dp, vertical = 6.dp),
                )
            }

            // ------------------------------------------------------------ orbe
            Column(
                modifier = Modifier.fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                StateOrb(connected = tunnelUp, modifier = Modifier.align(Alignment.CenterHorizontally))
                Text(
                    text = if (tunnelUp) "CONECTADO" else "DESCONECTADO",
                    color = if (tunnelUp) VpnMaxColors.Mint else VpnMaxColors.Muted,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 2.4.sp,
                    modifier = Modifier.padding(top = 14.dp),
                )
                Text(
                    text = when {
                        tunnelUp && account != null -> "tráfico bajo demanda · 10.66.66.0/24"
                        tunnelUp -> "túnel activo"
                        account?.unlimited == true -> "plan ilimitado listo para conectar"
                        else -> "pulsa conectar para levantar el túnel"
                    },
                    color = VpnMaxColors.Muted.copy(alpha = 0.8f),
                    fontSize = 11.sp,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }

            // ----------------------------------------------------------- cuota
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(
                                    Brush.horizontalGradient(
                                        listOf(
                                            VpnMaxColors.Violet.copy(alpha = 0.35f),
                                            VpnMaxColors.Cyan.copy(alpha = 0.22f),
                                        ),
                                    ),
                                )
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                        ) {
                            Text(
                                text = "PLAN",
                                color = VpnMaxColors.Text.copy(alpha = 0.9f),
                                fontSize = 10.sp,
                                letterSpacing = 1.4.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                        Text(
                            text = account?.plan ?: "sin plan activo",
                            color = VpnMaxColors.Text,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(start = 10.dp),
                        )
                    }

                    Spacer(Modifier.height(18.dp))

                    Row(verticalAlignment = Alignment.CenterVertically) {
                        QuotaRing(
                            progress = if (account?.unlimited == true || account?.remainingGb == null) {
                                1f
                            } else {
                                val total = (account?.trafficGb ?: 0).toFloat()
                                val used = (account?.usedGb ?: 0.0)
                                if (total <= 0f) 0f else (used / total).toFloat()
                            },
                            unlimited = account?.unlimited == true,
                        )
                        Column(modifier = Modifier.padding(start = 18.dp)) {
                            Text(
                                text = if (account?.unlimited == true) {
                                    "ILIMITADO"
                                } else if (account?.remainingGb != null) {
                                    "%s GB".format(formatGb(account?.remainingGb!!))
                                } else {
                                    "—"
                                },
                                color = VpnMaxColors.Text,
                                fontSize = 26.sp,
                                fontWeight = FontWeight.Black,
                                letterSpacing = (-0.5).sp,
                            )
                            Text(
                                text = if (account?.unlimited == true) {
                                    "sin cuota ni vencimiento"
                                } else {
                                    "restantes de ${account?.trafficGb ?: 0} GB"
                                },
                                color = VpnMaxColors.Muted,
                                fontSize = 11.sp,
                                modifier = Modifier.padding(top = 4.dp),
                            )
                            Text(
                                text = if (account?.usedGb != null) {
                                    "usado ${formatGb(account?.usedGb!!)} GB"
                                } else {
                                    ""
                                },
                                color = VpnMaxColors.Muted.copy(alpha = 0.75f),
                                fontSize = 11.sp,
                                modifier = Modifier.padding(top = 2.dp),
                            )
                        }
                    }

                    Spacer(Modifier.height(16.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        detail("vence", account?.expiresAt?.take(10) ?: "—")
                        detail("dispositivos", "${account?.maxDevices ?: 0}")
                        detail("túnel", awg?.endpointHost ?: "AWG")
                    }
                }
            }

            // ---------------------------------------------------------- acciones
            Column {
                GradientButton(
                    text = when {
                        busy && !tunnelUp -> "preparando túnel…"
                        busy -> "desconectando…"
                        tunnelUp -> "Desconectar"
                        else -> "Conectar"
                    },
                    trailing = if (tunnelUp) null else "→",
                    enabled = !busy,
                    colors = if (tunnelUp) {
                        listOf(VpnMaxColors.Rose, VpnMaxColors.Violet)
                    } else {
                        listOf(VpnMaxColors.Mint, VpnMaxColors.Cyan)
                    },
                    onClick = { toggle() },
                )

                Spacer(Modifier.height(12.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "descargar .ovpn",
                        color = VpnMaxColors.Muted,
                        fontSize = 12.sp,
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(enabled = !busy) {
                                busy = true
                                message = null
                                scope.launch {
                                    try {
                                        pendingProfile = withContext(Dispatchers.IO) { api.profile() }
                                        saveProfile.launch("vpnmax-android.ovpn")
                                    } catch (exc: Exception) {
                                        message = describe(exc)
                                    } finally {
                                        busy = false
                                    }
                                }
                            }
                            .padding(vertical = 6.dp),
                    )
                    Text(
                        text = "puerto 4443 · udp",
                        color = VpnMaxColors.Muted.copy(alpha = 0.6f),
                        fontSize = 11.sp,
                    )
                }

                AnimatedVisibility(visible = message != null, enter = fadeIn(), exit = fadeOut()) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(top = 12.dp),
                    ) {
                        Box(
                            modifier = Modifier
                                .size(6.dp)
                                .background(VpnMaxColors.Violet, CircleShape),
                        )
                        Text(
                            text = message ?: "",
                            color = VpnMaxColors.Muted,
                            fontSize = 11.sp,
                            modifier = Modifier.padding(start = 8.dp),
                        )
                    }
                }
            }
        }
    }

}

@Composable
private fun detail(label: String, value: String) {
    Column {
        Text(
            text = label.uppercase(),
            color = VpnMaxColors.Muted.copy(alpha = 0.7f),
            fontSize = 9.sp,
            letterSpacing = 1.2.sp,
        )
        Text(
            text = value,
            color = VpnMaxColors.Text,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}

private fun formatGb(value: Double): String =
    if (value >= 10.0) "%.0f".format(value) else "%.2f".format(value)

private fun describe(exc: Exception): String = when ((exc as? ApiException)?.status) {
    401 -> "tu sesión caducó, vuelve a entrar"
    402 -> "no hay plan activo: paga y el admin lo activa"
    409 -> "tu plan permite un dispositivo; revoca el actual"
    429 -> "demasiados intentos, espera unos minutos"
    else -> "no se pudo conectar: " + (exc.message ?: "error de red")
}
