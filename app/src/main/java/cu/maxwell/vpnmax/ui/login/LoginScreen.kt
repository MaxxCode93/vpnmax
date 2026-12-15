package cu.maxwell.vpnmax.ui.login

import android.util.Patterns
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.UserMessages
import cu.maxwell.vpnmax.ui.components.InkBackground
import cu.maxwell.vpnmax.ui.components.Panel
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.components.SonarLogo
import cu.maxwell.vpnmax.ui.components.StatusDot
import cu.maxwell.vpnmax.ui.components.VmField
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Acceso y alta de cuenta en una sola pantalla, sin scroll: la zona de la marca
 * ocupa el espacio que sobra y se encoge (o desaparece) con el teclado abierto.
 */
@Composable
fun LoginScreen(api: ApiClient, tokenStore: TokenStore, onLoggedIn: () -> Unit) {
    var registering by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var revealed by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var lastError by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current

    val emailOk = Patterns.EMAIL_ADDRESS.matcher(email).matches()
    val canSubmit = !busy && password.length >= 8 && if (registering) emailOk else email.isNotBlank()

    fun submit() {
        if (!canSubmit) return
        focus.clearFocus()
        error = null
        busy = true
        val creating = registering
        val mail = email.trim().lowercase()
        scope.launch {
            try {
                val session = withContext(Dispatchers.IO) {
                    if (creating) api.register(mail, password) else api.login(mail, password)
                }
                tokenStore.save(session.access, session.refresh)
                onLoggedIn()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val text = if (creating) UserMessages.forRegister(e) else UserMessages.forLogin(e)
                lastError = text
                error = text
            } finally {
                busy = false
            }
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        InkBackground(glow = VpnMaxColors.Signal, focusY = 0.17f)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .imePadding()
                .padding(horizontal = 24.dp)
                .padding(top = 8.dp, bottom = 14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // ----------------------------------------------------------- marca
            BoxWithConstraints(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
                contentAlignment = Alignment.Center,
            ) {
                // Se copia la medida a un val local: `maxHeight` pertenece a
                // BoxWithConstraintsScope y no se puede leer desde lambdas anidadas.
                val available = maxHeight
                // Lo que queda tras el nombre y el lema es para el logo.
                val logo = (available - 76.dp).coerceAtMost(190.dp)
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    if (logo >= 72.dp) SonarLogo(tint = VpnMaxColors.Signal, logoSize = logo)
                    if (available >= 52.dp) {
                        Text(
                            text = "VPN MAX",
                            color = VpnMaxColors.Text,
                            fontSize = 32.sp,
                            fontWeight = FontWeight.Black,
                            letterSpacing = (-0.5).sp,
                        )
                    }
                    if (available >= 76.dp) {
                        Text(
                            text = "Tu conexión, sin fronteras.",
                            color = VpnMaxColors.Muted,
                            fontSize = 14.sp,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                    }
                }
            }

            // ------------------------------------------------------ formulario
            Panel(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = 18.dp, vertical = 16.dp),
            ) {
                ModeTabs(registering = registering) {
                    registering = it
                    error = null
                }
                Spacer(Modifier.height(16.dp))

                VmField(
                    label = "Correo",
                    placeholder = "tucorreo@ejemplo.com",
                    value = email,
                    onValueChange = { email = it.trim() },
                    keyboardType = KeyboardType.Email,
                    imeAction = ImeAction.Next,
                    onImeAction = { focus.moveFocus(FocusDirection.Down) },
                    fieldHeight = 50.dp,
                )
                Spacer(Modifier.height(10.dp))
                VmField(
                    label = "Contraseña",
                    placeholder = "8 caracteres o más",
                    value = password,
                    onValueChange = { password = it },
                    keyboardType = KeyboardType.Password,
                    imeAction = ImeAction.Done,
                    onImeAction = { submit() },
                    isPassword = true,
                    revealed = revealed,
                    onToggleReveal = { revealed = !revealed },
                    fieldHeight = 50.dp,
                )

                AnimatedVisibility(
                    visible = error != null,
                    enter = fadeIn() + slideInVertically { it / 3 },
                    exit = fadeOut(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(top = 12.dp),
                    ) {
                        StatusDot(VpnMaxColors.Coral)
                        Text(
                            text = lastError,
                            color = VpnMaxColors.Coral,
                            fontSize = 13.sp,
                            lineHeight = 17.sp,
                            modifier = Modifier.padding(start = 10.dp),
                        )
                    }
                }

                Spacer(Modifier.height(16.dp))
                SignalButton(
                    text = if (registering) "Crear cuenta" else "Entrar",
                    loading = busy,
                    enabled = canSubmit || busy,
                    onClick = { submit() },
                )
            }

            // -------------------------------------------------------------- pie
            Spacer(Modifier.height(12.dp))
            if (registering) {
                Text(
                    text = "Al crear la cuenta podrás elegir un plan.",
                    color = VpnMaxColors.Faint,
                    fontSize = 12.sp,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(bottom = 8.dp),
                )
            }
            Credits()
        }
    }
}

/** Créditos del pie de la pantalla de acceso y registro. */
@Composable
private fun Credits() {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            text = "Crafted by Maxwell",
            color = VpnMaxColors.Muted,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 0.4.sp,
            textAlign = TextAlign.Center,
        )
        Text(
            text = "RhaSoft Team 2026",
            color = VpnMaxColors.Faint,
            fontSize = 11.sp,
            textAlign = TextAlign.Center,
            modifier = Modifier.padding(top = 2.dp),
        )
    }
}

/** Selector Entrar / Crear cuenta. */
@Composable
private fun ModeTabs(registering: Boolean, onChange: (Boolean) -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(VpnMaxColors.Ink.copy(alpha = 0.6f))
            .padding(4.dp),
    ) {
        Tab("Entrar", selected = !registering, modifier = Modifier.weight(1f)) { onChange(false) }
        Tab("Crear cuenta", selected = registering, modifier = Modifier.weight(1f)) { onChange(true) }
    }
}

@Composable
private fun Tab(text: String, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val background by animateColorAsState(
        targetValue = if (selected) VpnMaxColors.PanelHi else VpnMaxColors.Ink.copy(alpha = 0f),
        animationSpec = tween(180),
        label = "tab-bg",
    )
    val shape = RoundedCornerShape(11.dp)
    Box(
        modifier = modifier
            .clip(shape)
            .background(background)
            .clickable(role = Role.Tab, onClick = onClick)
            .padding(vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            color = if (selected) VpnMaxColors.Signal else VpnMaxColors.Muted,
            fontSize = 14.sp,
            fontWeight = FontWeight.Bold,
        )
    }
}
