package cu.maxwell.vpnmax.ui.login

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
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
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.core.network.PingQuality
import cu.maxwell.vpnmax.core.network.PingSnapshot
import cu.maxwell.vpnmax.core.network.UserMessages
import cu.maxwell.vpnmax.ui.components.InkBackground
import cu.maxwell.vpnmax.ui.components.LogoMark
import cu.maxwell.vpnmax.ui.components.Panel
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.components.StatusDot
import cu.maxwell.vpnmax.ui.components.qualityColor
import cu.maxwell.vpnmax.ui.components.rememberPing
import cu.maxwell.vpnmax.ui.status.ServerPill
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun LoginScreen(api: ApiClient, tokenStore: TokenStore, onLoggedIn: () -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var revealed by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var lastError by remember { mutableStateOf("") }
    val scope = rememberCoroutineScope()
    val focus = LocalFocusManager.current
    // Antes de entrar ya se ve si el servidor está vivo y cómo responde.
    val ping by rememberPing()

    val canSubmit = !busy && email.isNotBlank() && password.length >= 8

    fun submit() {
        if (!canSubmit) return
        focus.clearFocus()
        error = null
        busy = true
        scope.launch {
            try {
                val session = withContext(Dispatchers.IO) { api.login(email, password) }
                tokenStore.save(session.access, session.refresh)
                onLoggedIn()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val text = UserMessages.forLogin(e)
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
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp)
                .padding(top = 16.dp, bottom = 24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // ----------------------------------------------------------- marca
            SonarLogo(ping)
            Text(
                text = "VPN MAX",
                color = VpnMaxColors.Text,
                fontSize = 36.sp,
                fontWeight = FontWeight.Black,
                letterSpacing = (-0.5).sp,
            )
            Text(
                text = "Tu conexión, sin fronteras.",
                color = VpnMaxColors.Muted,
                fontSize = 15.sp,
                modifier = Modifier.padding(top = 6.dp),
            )
            Spacer(Modifier.height(16.dp))
            ServerPill(ping)
            Spacer(Modifier.height(28.dp))

            // ------------------------------------------------------ formulario
            Panel(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(horizontal = 22.dp, vertical = 24.dp),
            ) {
                Text(
                    text = "Entra a tu cuenta",
                    color = VpnMaxColors.Text,
                    fontSize = 21.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = (-0.3).sp,
                )
                Text(
                    text = "Usa el correo y la contraseña que te dio el administrador.",
                    color = VpnMaxColors.Muted,
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                    modifier = Modifier.padding(top = 6.dp),
                )
                Spacer(Modifier.height(22.dp))

                VmField(
                    label = "Correo",
                    placeholder = "tucorreo@ejemplo.com",
                    value = email,
                    onValueChange = { email = it.trim() },
                    keyboardType = KeyboardType.Email,
                    imeAction = ImeAction.Next,
                    onImeAction = { focus.moveFocus(FocusDirection.Down) },
                )
                Spacer(Modifier.height(14.dp))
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
                )

                AnimatedVisibility(
                    visible = error != null,
                    enter = fadeIn() + slideInVertically { it / 3 },
                    exit = fadeOut(),
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.padding(top = 16.dp),
                    ) {
                        StatusDot(VpnMaxColors.Coral)
                        Text(
                            text = lastError,
                            color = VpnMaxColors.Coral,
                            fontSize = 13.sp,
                            lineHeight = 18.sp,
                            modifier = Modifier.padding(start = 10.dp),
                        )
                    }
                }

                Spacer(Modifier.height(24.dp))
                SignalButton(
                    text = "Entrar",
                    loading = busy,
                    enabled = canSubmit || busy,
                    onClick = { submit() },
                )
            }

            // -------------------------------------------------------------- pie
            Spacer(Modifier.height(24.dp))
            Text(
                text = "El alta y los pagos los gestiona el administrador. " +
                    "Tu tráfico viaja por un túnel AmneziaWG cifrado.",
                color = VpnMaxColors.Faint,
                fontSize = 12.sp,
                lineHeight = 17.sp,
                textAlign = TextAlign.Center,
            )
        }
    }
}

/**
 * Logo con anillos de sonar que se expanden sin parar. Su color es el de la
 * calidad del enlace al servidor: lima si responde bien, coral si no responde.
 */
@Composable
private fun SonarLogo(ping: PingSnapshot) {
    val tint = if (ping.quality == PingQuality.Measuring) VpnMaxColors.Signal else qualityColor(ping.quality)
    val transition = rememberInfiniteTransition(label = "login-sonar")
    val phase by transition.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(4200, easing = LinearEasing)),
        label = "login-sonar-phase",
    )

    Box(modifier = Modifier.size(210.dp), contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val c = center
            val half = size.minDimension / 2f
            val start = 38.dp.toPx()
            for (k in 0..2) {
                val p = (phase + k / 3f) % 1f
                drawCircle(
                    color = tint.copy(alpha = (1f - p) * 0.38f),
                    radius = start + (half - start) * p,
                    center = c,
                    style = Stroke(width = 1.6.dp.toPx()),
                )
            }
        }
        LogoMark(markSize = 68.dp)
    }
}

@Composable
private fun VmField(
    label: String,
    placeholder: String,
    value: String,
    onValueChange: (String) -> Unit,
    keyboardType: KeyboardType,
    imeAction: ImeAction,
    onImeAction: () -> Unit,
    modifier: Modifier = Modifier,
    isPassword: Boolean = false,
    revealed: Boolean = false,
    onToggleReveal: (() -> Unit)? = null,
) {
    var focused by remember { mutableStateOf(false) }
    val border by animateColorAsState(
        targetValue = if (focused) VpnMaxColors.Signal else VpnMaxColors.Line,
        animationSpec = tween(160),
        label = "field-border",
    )
    val shape = RoundedCornerShape(16.dp)

    Column(modifier) {
        Text(
            text = label.uppercase(),
            color = if (focused) VpnMaxColors.Signal else VpnMaxColors.Muted,
            fontSize = 11.sp,
            fontWeight = FontWeight.SemiBold,
            letterSpacing = 1.4.sp,
        )
        Spacer(Modifier.height(8.dp))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(54.dp)
                .clip(shape)
                .background(VpnMaxColors.Ink.copy(alpha = 0.6f))
                .border(1.dp, border, shape)
                .padding(horizontal = 16.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(modifier = Modifier.weight(1f)) {
                if (value.isEmpty()) {
                    Text(text = placeholder, color = VpnMaxColors.Faint, fontSize = 16.sp)
                }
                BasicTextField(
                    value = value,
                    onValueChange = onValueChange,
                    singleLine = true,
                    textStyle = TextStyle(color = VpnMaxColors.Text, fontSize = 16.sp),
                    cursorBrush = SolidColor(VpnMaxColors.Signal),
                    visualTransformation = if (isPassword && !revealed) {
                        PasswordVisualTransformation()
                    } else {
                        VisualTransformation.None
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = keyboardType, imeAction = imeAction),
                    keyboardActions = KeyboardActions(
                        onNext = { onImeAction() },
                        onDone = { onImeAction() },
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .onFocusChanged { focused = it.isFocused },
                )
            }
            if (onToggleReveal != null) {
                Text(
                    text = if (revealed) "OCULTAR" else "VER",
                    color = VpnMaxColors.Muted,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 1.2.sp,
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(role = Role.Button) { onToggleReveal() }
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                )
            }
        }
    }
}
