package cu.maxwell.vpnmax.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicSecureTextField
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextObfuscationMode
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors

/** Campo de texto de la app: etiqueta en mayúsculas y borde que se enciende al enfocar. */
@Composable
fun VmField(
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
    fieldHeight: Dp = 54.dp,
) {
    var focused by remember { mutableStateOf(false) }
    val border by animateColorAsState(
        targetValue = if (focused) VpnMaxColors.Signal else VpnMaxColors.Line,
        animationSpec = tween(160),
        label = "field-border",
    )
    val shape = RoundedCornerShape(16.dp)

    // Estado interno del campo (API de estado de Compose), sincronizado en los dos
    // sentidos con `value` / `onValueChange` para que los llamadores no cambien.
    val state = rememberTextFieldState(value)
    val latestValue by rememberUpdatedState(value)

    // Del campo hacia fuera: cada cambio de texto avisa al llamador.
    LaunchedEffect(state) {
        snapshotFlow { state.text.toString() }.collect { text ->
            if (text != latestValue) onValueChange(text)
        }
    }
    // De fuera hacia dentro: si el llamador filtra o recorta el texto (trim, take),
    // el campo refleja ese valor.
    LaunchedEffect(value) {
        if (state.text.toString() != value) state.setTextAndPlaceCursorAtEnd(value)
    }

    val textStyle = TextStyle(color = VpnMaxColors.Text, fontSize = 16.sp)
    val cursorBrush = SolidColor(VpnMaxColors.Signal)
    val keyboardHandler = KeyboardActionHandler { onImeAction() }
    val keyboardOptions = KeyboardOptions(keyboardType = keyboardType, imeAction = imeAction)
    val fieldModifier = Modifier
        .fillMaxWidth()
        .onFocusChanged { focused = it.isFocused }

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
                .height(fieldHeight)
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
                if (isPassword) {
                    BasicSecureTextField(
                        state = state,
                        textStyle = textStyle,
                        cursorBrush = cursorBrush,
                        keyboardOptions = keyboardOptions,
                        onKeyboardAction = keyboardHandler,
                        textObfuscationMode = if (revealed) {
                            TextObfuscationMode.Visible
                        } else {
                            TextObfuscationMode.Hidden
                        },
                        modifier = fieldModifier,
                    )
                } else {
                    BasicTextField(
                        state = state,
                        textStyle = textStyle,
                        cursorBrush = cursorBrush,
                        keyboardOptions = keyboardOptions,
                        onKeyboardAction = keyboardHandler,
                        lineLimits = TextFieldLineLimits.SingleLine,
                        modifier = fieldModifier,
                    )
                }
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
