package cu.maxwell.vpnmax.ui.status

import android.app.Activity
import android.net.VpnService
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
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
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Estado de la cuenta y descarga del perfil .ovpn.
 *
 * El perfil llega ya personalizado por la API; aquí solo se escribe en el
 * fichero que el usuario elija (SAF), sin permisos de almacenamiento.
 */
@Composable
fun StatusScreen(api: ApiClient, tokenStore: TokenStore, onLogout: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var account by remember { mutableStateOf<Account?>(null) }
    var message by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var pendingProfile by remember { mutableStateOf<String?>(null) }
    var awg by remember { mutableStateOf<AwgConfig?>(null) }
    var rawConfig by remember { mutableStateOf<String?>(null) }
    val engine = remember { AwgEngine(context) }
    var tunnelUp by remember { mutableStateOf(engine.refreshState().name == "UP") }

    // Android exige permiso explícito del usuario para crear la interfaz VPN.
    val vpnPermission = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result -> tunnelUp = result.resultCode == Activity.RESULT_OK }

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

    LaunchedEffect(Unit) {
        try {
            account = withContext(Dispatchers.IO) { api.me() }
        } catch (exc: Exception) {
            message = describe(exc)
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    listOf(VpnMaxColors.Night, VpnMaxColors.Deep, VpnMaxColors.Night),
                ),
            ),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 28.dp, vertical = 48.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.Start,
        ) {
            Text(
                text = "VPN MAX",
                fontSize = 30.sp,
                fontWeight = FontWeight.Black,
                color = VpnMaxColors.Text,
                letterSpacing = 2.sp,
            )
            Text(
                text = account?.email ?: "Cuenta",
                fontSize = 15.sp,
                color = VpnMaxColors.Muted,
                modifier = Modifier.padding(top = 6.dp),
            )

            Spacer(Modifier.height(34.dp))

            if (account == null) {
                Text("Cargando tu cuenta…", color = VpnMaxColors.Muted, fontSize = 14.sp)
            } else {
                val acc = account ?: return@Column
                Text(
                    text = acc.plan ?: "Sin plan activo",
                    fontSize = 22.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = VpnMaxColors.Text,
                )
                Text(
                    text = when {
                        acc.expiresAt != null -> "Vence: ${acc.expiresAt}"
                        else -> "Aún no hay suscripción asociada"
                    },
                    fontSize = 13.sp,
                    color = VpnMaxColors.Muted,
                    modifier = Modifier.padding(top = 8.dp),
                )
                if (acc.unlimited) {
                    Text(
                        text = "Plan ILIMITADO · sin cuota ni vencimiento",
                        fontSize = 15.sp,
                        color = VpnMaxColors.Aurora,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                } else if (acc.remainingGb != null) {
                    Text(
                        text = "Te quedan %.2f GB de %d GB".format(acc.remainingGb, acc.trafficGb ?: 0),
                        fontSize = 14.sp,
                        color = VpnMaxColors.Text,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                    if (acc.usedGb != null && acc.usedGb > 0.0) {
                        Text(
                            text = "Usado: %.3f GB".format(acc.usedGb),
                            fontSize = 13.sp,
                            color = VpnMaxColors.Muted,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }
            }

            Spacer(Modifier.height(34.dp))

            Button(
                enabled = !busy,
                onClick = {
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
                },
                shape = RoundedCornerShape(18.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = VpnMaxColors.Aurora,
                    contentColor = Color(0xFF04121A),
                ),
                modifier = Modifier.fillMaxWidth().height(54.dp),
            ) {
                Text(
                    text = if (busy) "Preparando perfil…" else "Descargar perfil VPN",
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 16.sp,
                )
            }

            Spacer(Modifier.height(12.dp))

            OutlinedButton(
                enabled = !busy,
                onClick = {
                    message = null
                    if (tunnelUp) {
                        busy = true
                        scope.launch {
                            try {
                                val state = withContext(Dispatchers.IO) {
                                    engine.disconnect()
                                    engine.refreshState()
                                }
                                tunnelUp = state.name == "UP"
                                message = "Túnel desconectado."
                            } catch (exc: Exception) {
                                message = "No se pudo desconectar: ${exc.message}"
                            } finally {
                                busy = false
                            }
                        }
                    } else {
                        val intent = VpnService.prepare(context)
                        if (intent != null) {
                            vpnPermission.launch(intent)
                            message = "Acepta el permiso de VPN de Android y volveré a conectar."
                        } else {
                            busy = true
                            scope.launch {
                                try {
                                    val raw = withContext(Dispatchers.IO) { api.amneziawgConfig() }
                                    awg = AwgConfig.parse(raw)
                                    rawConfig = raw
                                    withContext(Dispatchers.IO) { engine.connect(raw) }
                                    val state = engine.refreshState()
                                    tunnelUp = state.name == "UP"
                                    message = if (tunnelUp) {
                                        "Conectado. ${engine.statistics()}"
                                    } else {
                                        "El túnel no arrancó (revisa el log)."
                                    }
                                } catch (exc: Exception) {
                                    message = "No se pudo conectar: ${exc.message}"
                                } finally {
                                    busy = false
                                }
                            }
                        }
                    }
                },
                shape = RoundedCornerShape(18.dp),
                modifier = Modifier.fillMaxWidth().height(50.dp),
            ) {
                Text(
                    text = if (tunnelUp) "Desconectar túnel" else "Conectar túnel",
                    color = VpnMaxColors.Aurora,
                    fontSize = 15.sp,
                )
            }

            if (awg != null) {
                Text(
                    text = "IP fija ${awg!!.address} · ofuscación ${awg!!.obfuscation.size} parámetros",
                    fontSize = 12.sp,
                    color = VpnMaxColors.Muted,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }

            Spacer(Modifier.height(12.dp))

            OutlinedButton(
                onClick = {
                    tokenStore.clear()
                    onLogout()
                },
                shape = RoundedCornerShape(18.dp),
                modifier = Modifier.fillMaxWidth().height(50.dp),
            ) {
                Text("Cerrar sesión", color = VpnMaxColors.Muted, fontSize = 15.sp)
            }

            if (message != null) {
                Text(
                    text = message!!,
                    fontSize = 13.sp,
                    color = VpnMaxColors.Violet,
                    modifier = Modifier.padding(top = 16.dp),
                )
            }
        }
    }
}

private fun describe(exc: Exception): String = when ((exc as? ApiException)?.status) {
    401 -> "Tu sesión caducó. Vuelve a entrar."
    500 -> "El servidor aún no tiene la plantilla OpenVPN."
    else -> "No se pudo conectar: " + (exc.message ?: "error de red")
}
