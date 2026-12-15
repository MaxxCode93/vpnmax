package cu.maxwell.vpnmax.ui.status

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.network.Plan
import cu.maxwell.vpnmax.core.network.Purchase
import cu.maxwell.vpnmax.core.util.Format
import cu.maxwell.vpnmax.core.util.PlanTime
import cu.maxwell.vpnmax.ui.components.ButtonTone
import cu.maxwell.vpnmax.ui.components.Panel
import cu.maxwell.vpnmax.ui.components.SignalButton
import cu.maxwell.vpnmax.ui.components.Skeleton
import cu.maxwell.vpnmax.ui.components.SonarLogo
import cu.maxwell.vpnmax.ui.components.StatusDot
import cu.maxwell.vpnmax.ui.components.VmField
import cu.maxwell.vpnmax.ui.theme.VpnMaxColors
import cu.maxwell.vpnmax.ui.theme.VpnMaxMono

/** Catálogo de planes en la pantalla de compra. */
sealed interface PlansUi {
    data object Loading : PlansUi
    data class Failed(val message: String) : PlansUi
    data class Ready(val plans: List<Plan>) : PlansUi
}

/** Máximo de planes que caben sin scroll en una pantalla pequeña. */
private const val MAX_VISIBLE_PLANS = 6

/**
 * Elegir un plan y pedirlo. Todo cabe en pantalla: las filas reparten la altura
 * disponible (entre 56 y 84 dp) y el resto de piezas son de tamaño fijo.
 */
@Composable
fun PlansPanel(
    plans: PlansUi,
    renewing: Boolean,
    selectedId: Int?,
    onSelect: (Int) -> Unit,
    contact: String,
    onContact: (String) -> Unit,
    busy: Boolean,
    onRequest: () -> Unit,
    onRetry: () -> Unit,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val ready = plans as? PlansUi.Ready
    val visible = ready?.plans?.take(MAX_VISIBLE_PLANS).orEmpty()
    val selected = visible.firstOrNull { it.id == selectedId }

    Column(modifier = modifier.fillMaxSize().imePadding()) {
        if (onBack != null) {
            TextAction("← VOLVER", VpnMaxColors.Muted, onBack)
            Spacer(Modifier.height(2.dp))
        }
        Text(
            text = if (renewing) "Renueva o recarga" else "Elige tu plan",
            color = VpnMaxColors.Text,
            fontSize = 26.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = (-0.5).sp,
        )
        Text(
            text = if (renewing) {
                "Se suma a tu plan actual: datos y días."
            } else {
                "Pídelo aquí y un administrador lo activa en cuanto confirme el pago."
            },
            color = VpnMaxColors.Muted,
            fontSize = 13.sp,
            lineHeight = 18.sp,
            modifier = Modifier.padding(top = 4.dp),
        )
        Spacer(Modifier.height(14.dp))

        BoxWithConstraints(modifier = Modifier.weight(1f).fillMaxWidth()) {
            when (plans) {
                PlansUi.Loading -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    repeat(3) { Skeleton(Modifier.fillMaxWidth().height(68.dp), RoundedCornerShape(18.dp)) }
                }
                is PlansUi.Failed -> Column(verticalArrangement = Arrangement.Center, modifier = Modifier.fillMaxSize()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        StatusDot(VpnMaxColors.Coral)
                        Text(
                            text = plans.message,
                            color = VpnMaxColors.Text,
                            fontSize = 14.sp,
                            lineHeight = 19.sp,
                            modifier = Modifier.padding(start = 10.dp),
                        )
                    }
                    Spacer(Modifier.height(12.dp))
                    SignalButton(text = "Reintentar", tone = ButtonTone.Ghost, onClick = onRetry)
                }
                is PlansUi.Ready -> if (visible.isEmpty()) {
                    Column(verticalArrangement = Arrangement.Center, modifier = Modifier.fillMaxSize()) {
                        Text(
                            text = "Ahora mismo no hay planes disponibles. Vuelve a intentarlo más tarde.",
                            color = VpnMaxColors.Muted,
                            fontSize = 14.sp,
                            lineHeight = 20.sp,
                        )
                    }
                } else {
                    val gap = 8.dp
                    val rowHeight = ((maxHeight - gap * (visible.size - 1)) / visible.size).coerceIn(56.dp, 84.dp)
                    Column(verticalArrangement = Arrangement.spacedBy(gap)) {
                        visible.forEach { plan ->
                            PlanRow(plan, selected = plan.id == selectedId, height = rowHeight) { onSelect(plan.id) }
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(12.dp))
        VmField(
            label = "Contacto (opcional)",
            placeholder = "Teléfono o Telegram, si prefieres",
            value = contact,
            onValueChange = { onContact(it.take(120)) },
            keyboardType = KeyboardType.Text,
            imeAction = ImeAction.Done,
            onImeAction = {},
            fieldHeight = 46.dp,
        )
        Spacer(Modifier.height(12.dp))
        SignalButton(
            text = selected?.let { "Solicitar · ${price(it.priceCup)}" } ?: "Elige un plan",
            loading = busy,
            enabled = selected != null || busy,
            onClick = onRequest,
        )
    }
}

@Composable
private fun PlanRow(plan: Plan, selected: Boolean, height: androidx.compose.ui.unit.Dp, onClick: () -> Unit) {
    val border by animateColorAsState(
        targetValue = if (selected) VpnMaxColors.Signal else VpnMaxColors.Line,
        animationSpec = tween(160),
        label = "plan-border",
    )
    val shape = RoundedCornerShape(18.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(height)
            .clip(shape)
            .background(if (selected) VpnMaxColors.Signal.copy(alpha = 0.07f) else VpnMaxColors.Panel.copy(alpha = 0.94f))
            .border(if (selected) 1.5.dp else 1.dp, border, shape)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(20.dp)
                .clip(CircleShape)
                .border(1.5.dp, if (selected) VpnMaxColors.Signal else VpnMaxColors.Faint, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            if (selected) {
                Box(Modifier.size(10.dp).clip(CircleShape).background(VpnMaxColors.Signal))
            }
        }
        Column(modifier = Modifier.weight(1f).padding(horizontal = 14.dp)) {
            Text(
                text = plan.name,
                color = VpnMaxColors.Text,
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = planDetail(plan),
                color = VpnMaxColors.Muted,
                fontSize = 12.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(
                text = price(plan.priceCup).removeSuffix(" CUP"),
                color = if (selected) VpnMaxColors.Signal else VpnMaxColors.Text,
                fontSize = 18.sp,
                fontWeight = FontWeight.Black,
                fontFamily = VpnMaxMono,
            )
            Text(text = "CUP", color = VpnMaxColors.Faint, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

private fun planDetail(plan: Plan): String {
    val data = if (plan.trafficGb <= 0) "Sin límite" else "${plan.trafficGb} GB"
    val devices = if (plan.maxDevices == 1) "1 dispositivo" else "${plan.maxDevices} dispositivos"
    return "$data · ${plan.days} días · $devices"
}

/** 1000 → "1 000 CUP". */
private fun price(cup: Int): String = String.format(java.util.Locale.ROOT, "%,d", cup).replace(',', ' ') + " CUP"

/**
 * Solicitud enviada: queda a la espera de un administrador. La pantalla se
 * actualiza sola (la comprueba el llamador) y se puede cancelar.
 */
@Composable
fun PendingPanel(
    purchase: Purchase,
    email: String?,
    sentAgoSeconds: Long?,
    busy: Boolean,
    onRefresh: () -> Unit,
    onCancel: () -> Unit,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier.fillMaxSize(),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (onBack != null) {
            Row(Modifier.fillMaxWidth()) { TextAction("← VOLVER", VpnMaxColors.Muted, onBack) }
        }
        BoxWithConstraints(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            contentAlignment = Alignment.Center,
        ) {
            val logo = (maxHeight - 250.dp).coerceIn(0.dp, 190.dp)
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                if (logo >= 70.dp) SonarLogo(tint = VpnMaxColors.Amber, logoSize = logo)
                Text(
                    text = "Solicitud enviada",
                    color = VpnMaxColors.Text,
                    fontSize = 26.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = (-0.5).sp,
                )
                Text(
                    text = "Esperando a un administrador" + (sentAgoSeconds?.let { " · ${Format.ago(it)}" } ?: ""),
                    color = VpnMaxColors.Amber,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }

        Panel(
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 14.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    SectionLabel("PLAN SOLICITADO")
                    Text(
                        text = purchase.plan,
                        color = VpnMaxColors.Text,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 2.dp),
                    )
                }
                Text(
                    text = price(purchase.priceCup),
                    color = VpnMaxColors.Signal,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Black,
                    fontFamily = VpnMaxMono,
                )
            }
            Text(
                text = "Te escribiremos a ${email ?: "tu correo"} con las instrucciones de pago. " +
                    "Al confirmarlo, el plan se activa solo en esta pantalla.",
                color = VpnMaxColors.Muted,
                fontSize = 12.sp,
                lineHeight = 17.sp,
                modifier = Modifier.padding(top = 10.dp),
            )
        }

        Spacer(Modifier.height(12.dp))
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SignalButton(
                text = "Actualizar",
                tone = ButtonTone.Ghost,
                enabled = !busy,
                onClick = onRefresh,
                modifier = Modifier.weight(1f),
            )
            SignalButton(
                text = "Cancelar",
                tone = ButtonTone.Coral,
                loading = busy,
                onClick = onCancel,
                modifier = Modifier.weight(1f),
            )
        }
    }
}

/** Segundos desde un instante ISO del servidor, con la hora del servidor como referencia. */
fun secondsSince(iso: String?, serverNowMillis: Long): Long? =
    PlanTime.parse(iso)?.let { ((serverNowMillis - it.toEpochMilli()) / 1000L).coerceAtLeast(0L) }
