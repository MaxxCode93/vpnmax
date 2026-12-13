package cu.maxwell.vpnmax.ui.login

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.ApiException
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun LoginScreen(api: ApiClient, tokenStore: TokenStore, onLoggedIn: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    val glow = rememberInfiniteTransition(label = "glow")
    val shift by glow.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(9000), RepeatMode.Reverse),
        label = "shift",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.linearGradient(
                    colors = listOf(VpnMaxColors.Night, VpnMaxColors.Violet.copy(alpha = 0.25f), VpnMaxColors.Night),
                    start = androidx.compose.ui.geometry.Offset(0f, 0f),
                    end = androidx.compose.ui.geometry.Offset(1200f * shift, 2400f),
                ),
            ),
    ) {
        // Halo de fondo: efecto propio, sin librerías externas.
        Box(
            modifier = Modifier
                .padding(top = 80.dp)
                .size(220.dp)
                .blur(60.dp)
                .background(VpnMaxColors.Aurora.copy(alpha = 0.28f))
                .align(Alignment.TopCenter),
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 28.dp, vertical = 48.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.Start,
        ) {
            Text(
                text = "VPN MAX",
                fontSize = 34.sp,
                fontWeight = FontWeight.Black,
                color = VpnMaxColors.Text,
                letterSpacing = 2.sp,
            )
            Text(
                text = "Tu conexión, sin fronteras.",
                fontSize = 15.sp,
                color = VpnMaxColors.Muted,
                modifier = Modifier.padding(top = 6.dp),
            )

            Spacer(Modifier.height(40.dp))

            OutlinedTextField(
                value = email,
                onValueChange = { email = it.trim() },
                label = { Text("Correo") },
                singleLine = true,
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = VpnMaxColors.Aurora,
                    unfocusedBorderColor = VpnMaxColors.Muted.copy(alpha = 0.4f),
                    focusedTextColor = VpnMaxColors.Text,
                    unfocusedTextColor = VpnMaxColors.Text,
                ),
                modifier = Modifier.fillMaxWidth(),
            )

            Spacer(Modifier.height(14.dp))

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Contraseña") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                shape = RoundedCornerShape(16.dp),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = VpnMaxColors.Aurora,
                    unfocusedBorderColor = VpnMaxColors.Muted.copy(alpha = 0.4f),
                    focusedTextColor = VpnMaxColors.Text,
                    unfocusedTextColor = VpnMaxColors.Text,
                ),
                modifier = Modifier.fillMaxWidth(),
            )

            Spacer(Modifier.height(28.dp))

            Button(
                enabled = !busy && email.isNotBlank() && password.length >= 8,
                onClick = {
                    error = null
                    busy = true
                    scope.launch {
                        try {
                            val session = withContext(Dispatchers.IO) { api.login(email, password) }
                            tokenStore.save(session.access, session.refresh)
                            onLoggedIn()
                        } catch (exc: Exception) {
                            error = when ((exc as? ApiException)?.status) {
                                401 -> "Correo o contraseña incorrectos."
                                403 -> "Esa cuenta está suspendida."
                                422 -> "Revisa el correo y usa una contraseña de 8+ caracteres."
                                else -> "No se pudo conectar: " + (exc.message ?: "error de red")
                            }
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
                modifier = Modifier
                    .fillMaxWidth()
                    .height(54.dp)
                    .clip(RoundedCornerShape(18.dp)),
            ) {
                Text(
                    text = if (busy) "Conectando…" else "Entrar",
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 16.sp,
                )
            }

            if (error != null) {
                Text(
                    text = error!!,
                    fontSize = 13.sp,
                    color = VpnMaxColors.Violet,
                    modifier = Modifier.padding(top = 14.dp),
                )
            }
        }
    }
}
