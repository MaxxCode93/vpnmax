package cu.maxwell.vpnmax.ui.login

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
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
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.ApiException
import cu.maxwell.vpnmax.ui.components.AuroraBackground
import cu.maxwell.vpnmax.ui.components.GlassCard
import cu.maxwell.vpnmax.ui.components.GradientButton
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

    val shimmer = rememberInfiniteTransition(label = "brand")
    val sweep by shimmer.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(9000, easing = LinearEasing), RepeatMode.Reverse),
        label = "sweep",
    )

    Box(modifier = Modifier.fillMaxSize()) {
        AuroraBackground()

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 24.dp)
                .padding(top = 56.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.SpaceBetween,
        ) {
            // ---------------------------------------------------------- marca
            Column {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .background(VpnMaxColors.Mint, CircleShape),
                    )
                    Text(
                        text = "VPN MAX",
                        color = VpnMaxColors.Text,
                        fontSize = 38.sp,
                        fontWeight = FontWeight.Black,
                        letterSpacing = (-1).sp,
                        modifier = Modifier.padding(start = 10.dp),
                    )
                }
                Text(
                    text = "tu conexión, sin fronteras",
                    color = VpnMaxColors.Muted,
                    fontSize = 13.sp,
                    letterSpacing = 0.6.sp,
                    modifier = Modifier.padding(top = 8.dp),
                )
                // Trazo de luz que respira bajo la marca.
                Box(
                    modifier = Modifier
                        .padding(top = 22.dp)
                        .fillMaxWidth(sweep * 0.9f + 0.1f)
                        .height(2.dp)
                        .background(
                            Brush.horizontalGradient(
                                listOf(
                                    VpnMaxColors.Mint.copy(alpha = 0.0f),
                                    VpnMaxColors.Mint.copy(alpha = 0.9f),
                                    VpnMaxColors.Violet.copy(alpha = 0.7f),
                                    VpnMaxColors.Cyan.copy(alpha = 0.0f),
                                ),
                            ),
                        )
                        .alpha(0.9f),
                )
            }

            // -------------------------------------------------------- formulario
            GlassCard(modifier = Modifier.fillMaxWidth()) {
                Column {
                    Text(
                        text = "ENTRAR",
                        color = VpnMaxColors.Muted,
                        fontSize = 11.sp,
                        letterSpacing = 1.6.sp,
                        fontWeight = FontWeight.Medium,
                    )
                    Spacer(Modifier.height(14.dp))

                    OutlinedTextField(
                        value = email,
                        onValueChange = { email = it.trim() },
                        label = { Text("correo", fontSize = 13.sp) },
                        singleLine = true,
                        shape = RoundedCornerShape(16.dp),
                        colors = fieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(12.dp))

                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it },
                        label = { Text("contraseña", fontSize = 13.sp) },
                        singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        shape = RoundedCornerShape(16.dp),
                        colors = fieldColors(),
                        modifier = Modifier.fillMaxWidth(),
                    )

                    AnimatedVisibility(
                        visible = error != null,
                        enter = fadeIn() + slideInVertically { it / 3 },
                        exit = fadeOut(),
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(top = 14.dp),
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(7.dp)
                                    .background(VpnMaxColors.Danger, CircleShape),
                            )
                            Text(
                                text = error ?: "",
                                color = VpnMaxColors.Rose,
                                fontSize = 12.sp,
                                modifier = Modifier.padding(start = 8.dp),
                            )
                        }
                    }

                    Spacer(Modifier.height(18.dp))
                    GradientButton(
                        text = if (busy) "entrando…" else "Entrar",
                        trailing = if (busy) null else "→",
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
                                        401 -> "correo o contraseña incorrectos"
                                        403 -> "esa cuenta está suspendida"
                                        422 -> "revisa el correo y usa 8+ caracteres"
                                        429 -> "demasiados intentos, espera unos minutos"
                                        else -> "no se pudo conectar (${exc.javaClass.simpleName})"
                                    }
                                } finally {
                                    busy = false
                                }
                            }
                        },
                    )
                }
            }

            // ------------------------------------------------------------ pie
            Column {
                Text(
                    text = "cifrado de extremo a extremo · sin registros de navegación",
                    color = VpnMaxColors.Muted.copy(alpha = 0.80f),
                    fontSize = 11.sp,
                    letterSpacing = 0.4.sp,
                )
                Box(
                    modifier = Modifier
                        .padding(top = 10.dp)
                        .fillMaxWidth(0.55f)
                        .height(1.dp)
                        .background(
                            Brush.linearGradient(
                                listOf(VpnMaxColors.Line, Color.Transparent),
                            ),
                        ),
                )
                Text(
                    text = "AmneziaWG · 10.66.66.0/24",
                    color = VpnMaxColors.Muted.copy(alpha = 0.55f),
                    fontSize = 10.sp,
                    modifier = Modifier.padding(top = 8.dp),
                )
            }
        }
    }
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = VpnMaxColors.Mint,
    unfocusedBorderColor = VpnMaxColors.Line,
    focusedLabelColor = VpnMaxColors.Mint,
    unfocusedLabelColor = VpnMaxColors.Muted,
    focusedTextColor = VpnMaxColors.Text,
    unfocusedTextColor = VpnMaxColors.Text,
    cursorColor = VpnMaxColors.Mint,
    focusedContainerColor = VpnMaxColors.Night.copy(alpha = 0.35f),
    unfocusedContainerColor = VpnMaxColors.Night.copy(alpha = 0.2f),
)
