package cu.maxwell.vpnmax.ui.status

import android.content.Intent
import android.net.Uri
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cu.maxwell.vpnmax.core.network.AdminWhatsapp
import cu.maxwell.vpnmax.core.network.PaymentOptions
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

private const val MAX_VISIBLE_PLANS = 6

private fun methodTitle(method: String): String = when (method) {
    "bandec" -> "BANDEC"
    "bpa" -> "BPA"
    "saldo_movil" -> "Saldo móvil"
    else -> method
}

private fun openWhatsapp(context: android.content.Context, phone: String, message: String) {
    val digits = phone.filter { it.isDigit() }
    val url = "https://wa.me/$digits?text=${Uri.encode(message)}"
    runCatching {
        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PlansPanel(
    plans: PlansUi,
    renewing: Boolean,
    selectedId: Int?,
    onSelect: (Int) -> Unit,
    paymentOptions: PaymentOptions?,
    paymentMethod: String,
    onPaymentMethod: (String) -> Unit,
    paymentRef: String,
    onPaymentRef: (String) -> Unit,
    proofName: String?,
    hasProof: Boolean,
    onPickProof: () -> Unit,
    contact: String,
    onContact: (String) -> Unit,
    email: String?,
    busy: Boolean,
    onRequest: () -> Unit,
    onRetry: () -> Unit,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val ready = plans as? PlansUi.Ready
    val visible = ready?.plans?.take(MAX_VISIBLE_PLANS).orEmpty()
    val selected = visible.firstOrNull { it.id == selectedId }
    val accounts = paymentOptions?.accounts.orEmpty().filter { it.method == paymentMethod }
    val whatsapps = paymentOptions?.whatsappAdmins.orEmpty()
    val clipboard = LocalClipboardManager.current
    val context = LocalContext.current

    Column(
        modifier = modifier
            .fillMaxSize()
            .imePadding()
            .verticalScroll(rememberScrollState()),
    ) {
        if (onBack != null) {
            TextAction("← VOLVER", VpnMaxColors.Muted, onBack)
            Spacer(Modifier.height(2.dp))
        }
        Text(
            text = if (renewing) "Renueva o recarga" else "Elige tu plan",
            color = VpnMaxColors.Text,
            fontSize = 24.sp,
            fontWeight = FontWeight.Black,
            letterSpacing = (-0.5).sp,
        )
        Text(
            text = if (renewing) {
                "Se suma a tu plan actual: datos y días."
            } else {
                "Paga primero, sube la captura del SMS y envía tu solicitud."
            },
            color = VpnMaxColors.Muted,
            fontSize = 12.sp,
            lineHeight = 17.sp,
            modifier = Modifier.padding(top = 3.dp),
        )
        Spacer(Modifier.height(10.dp))

        when (plans) {
            PlansUi.Loading -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                repeat(3) { Skeleton(Modifier.fillMaxWidth().height(64.dp), RoundedCornerShape(16.dp)) }
            }
            is PlansUi.Failed -> Column(verticalArrangement = Arrangement.Center) {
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
                Spacer(Modifier.height(10.dp))
                SignalButton(text = "Reintentar", tone = ButtonTone.Ghost, onClick = onRetry)
            }
            is PlansUi.Ready -> if (visible.isEmpty()) {
                Text(
                    text = "Ahora mismo no hay planes disponibles. Vuelve a intentarlo más tarde.",
                    color = VpnMaxColors.Muted,
                    fontSize = 14.sp,
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
                    visible.forEach { plan ->
                        PlanRow(plan, selected = plan.id == selectedId, height = 64.dp) { onSelect(plan.id) }
                    }
                }
            }
        }

        Spacer(Modifier.height(12.dp))

        val proofEnabled = paymentOptions?.proofMethodEnabled ?: true
        val waEnabled = paymentOptions?.whatsappMethodEnabled ?: true
        var selectedMode by remember { mutableStateOf("proof") }
        val activeMode = when {
            !proofEnabled && !waEnabled -> "none"
            proofEnabled && waEnabled -> selectedMode
            proofEnabled -> "proof"
            else -> "whatsapp"
        }

        if (activeMode == "none") {
            Panel(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(14.dp),
            ) {
                Text(
                    text = "Los métodos de pago están pausados temporalmente. Vuelve a intentarlo más tarde.",
                    color = VpnMaxColors.Amber,
                    fontSize = 12.sp,
                    lineHeight = 17.sp,
                )
            }
            Spacer(Modifier.height(12.dp))
            return@Column
        }

        if (proofEnabled && waEnabled) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf("proof" to "Enviar comprobante", "whatsapp" to "Vía WhatsApp").forEach { (id, title) ->
                    val active = activeMode == id
                    val shape = RoundedCornerShape(12.dp)
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(shape)
                            .background(if (active) VpnMaxColors.Signal else VpnMaxColors.Panel)
                            .border(1.dp, if (active) VpnMaxColors.Signal else VpnMaxColors.Line, shape)
                            .clickable { selectedMode = id }
                            .padding(vertical = 10.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = title,
                            color = if (active) VpnMaxColors.OnSignal else VpnMaxColors.Muted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
        }

        if (activeMode == "whatsapp") {
            Panel(
                modifier = Modifier.fillMaxWidth(),
                contentPadding = PaddingValues(14.dp),
            ) {
                Text(
                    text = "1. Elige un administrador de WhatsApp.\n2. Envía tu captura de pago (BANDEC, BPA o Saldo móvil) y tu correo (${email ?: "tu cuenta"}).\n3. El admin activará el plan directamente.",
                    color = VpnMaxColors.Muted,
                    fontSize = 12.sp,
                    lineHeight = 18.sp,
                )
            }
            if (whatsapps.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                whatsapps.forEach { wa ->
                    val planText = selected?.let { "${it.name} (${price(it.priceCup)})" } ?: "un plan"
                    val msg = "Hola, soy ${email ?: "usuario"}. Quiero activar el plan $planText vía WhatsApp. Enseguida envío mi comprobante de pago."
                    SignalButton(
                        text = "WhatsApp ${wa.name} · ${wa.phone}",
                        tone = ButtonTone.Signal,
                        onClick = { openWhatsapp(context, wa.phone, msg) },
                    )
                    Spacer(Modifier.height(8.dp))
                }
            }
            Spacer(Modifier.height(12.dp))
            return@Column
        }

        // Vía de pago: BANDEC / BPA / Saldo móvil
        SectionLabel("VÍA DE PAGO")
        Spacer(Modifier.height(6.dp))
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf("bandec", "bpa", "saldo_movil").forEach { m ->
                val active = paymentMethod == m
                val shape = RoundedCornerShape(12.dp)
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(shape)
                        .background(if (active) VpnMaxColors.Signal.copy(alpha = 0.14f) else VpnMaxColors.Panel)
                        .border(1.dp, if (active) VpnMaxColors.Signal else VpnMaxColors.Line, shape)
                        .clickable { onPaymentMethod(m) }
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = methodTitle(m),
                        color = if (active) VpnMaxColors.Signal else VpnMaxColors.Muted,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                    )
                }
            }
        }

        Spacer(Modifier.height(8.dp))

        // Cuentas receptoras para la vía seleccionada
        Panel(
            modifier = Modifier.fillMaxWidth(),
            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
        ) {
            if (accounts.isEmpty()) {
                Text(
                    text = "No hay cuentas de ${methodTitle(paymentMethod)} activas ahora. Escribe a un admin por WhatsApp.",
                    color = VpnMaxColors.Amber,
                    fontSize = 12.sp,
                    lineHeight = 16.sp,
                )
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    accounts.forEach { acc ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                                Text(
                                    text = acc.accountNumber,
                                    color = VpnMaxColors.Text,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    fontFamily = VpnMaxMono,
                                )
                                val detail = listOfNotNull(acc.label, acc.holderName, acc.instructions)
                                    .joinToString(" · ")
                                if (detail.isNotBlank()) {
                                    Text(
                                        text = detail,
                                        color = VpnMaxColors.Muted,
                                        fontSize = 11.sp,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                            }
                            TextAction(
                                text = "COPIAR",
                                color = VpnMaxColors.Ice,
                                onClick = { clipboard.setText(AnnotatedString(acc.accountNumber)) },
                            )
                        }
                    }
                }
            }
        }

        Spacer(Modifier.height(10.dp))
        VmField(
            label = if (paymentMethod == "saldo_movil") "Teléfono emisor *" else "Referencia / No. operación *",
            placeholder = if (paymentMethod == "saldo_movil") "+53 5XXXXXXX" else "Ej. TM2412... o *4321",
            value = paymentRef,
            onValueChange = { onPaymentRef(it.take(120)) },
            keyboardType = KeyboardType.Text,
            imeAction = ImeAction.Next,
            onImeAction = {},
            fieldHeight = 44.dp,
        )

        Spacer(Modifier.height(8.dp))
        VmField(
            label = "Tu WhatsApp / Telegram (opcional)",
            placeholder = "Ej. +53 5XXXXXXX o @usuario",
            value = contact,
            onValueChange = { onContact(it.take(120)) },
            keyboardType = KeyboardType.Text,
            imeAction = ImeAction.Done,
            onImeAction = {},
            fieldHeight = 44.dp,
        )

        Spacer(Modifier.height(10.dp))
        SignalButton(
            text = if (hasProof) "✓ Captura lista (${proofName ?: "imagen"})" else "Adjuntar captura del SMS *",
            tone = if (hasProof) ButtonTone.Ghost else ButtonTone.Ghost,
            enabled = !busy,
            onClick = onPickProof,
        )

        Spacer(Modifier.height(10.dp))
        SignalButton(
            text = selected?.let { "Enviar con captura · ${price(it.priceCup)}" } ?: "Elige un plan",
            loading = busy,
            enabled = (selected != null && paymentRef.trim().length >= 3 && hasProof) || busy,
            onClick = onRequest,
        )

        if (whatsapps.isNotEmpty()) {
            Spacer(Modifier.height(10.dp))
            SectionLabel("WHATSAPP DE ADMINS")
            Spacer(Modifier.height(6.dp))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                whatsapps.forEach { wa ->
                    val shape = RoundedCornerShape(10.dp)
                    val planText = selected?.let { "${it.name} (${price(it.priceCup)})" } ?: "un plan"
                    val msg = "Hola, soy ${email ?: "usuario"}. Quiero pagar $planText por ${methodTitle(paymentMethod)}${if (paymentRef.isNotBlank()) " (Ref: ${paymentRef.trim()})" else ""}."
                    Box(
                        modifier = Modifier
                            .clip(shape)
                            .background(VpnMaxColors.Panel)
                            .border(1.dp, VpnMaxColors.Signal.copy(alpha = 0.45f), shape)
                            .clickable { openWhatsapp(context, wa.phone, msg) }
                            .padding(horizontal = 12.dp, vertical = 7.dp),
                    ) {
                        Text(
                            text = wa.name,
                            color = VpnMaxColors.Signal,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                        )
                    }
                }
            }
        }
        Spacer(Modifier.height(12.dp))
    }
}

@Composable
private fun PlanRow(plan: Plan, selected: Boolean, height: androidx.compose.ui.unit.Dp, onClick: () -> Unit) {
    val border by animateColorAsState(
        targetValue = if (selected) VpnMaxColors.Signal else VpnMaxColors.Line,
        animationSpec = tween(160),
        label = "plan-border",
    )
    val shape = RoundedCornerShape(16.dp)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(height)
            .clip(shape)
            .background(if (selected) VpnMaxColors.Signal.copy(alpha = 0.07f) else VpnMaxColors.Panel.copy(alpha = 0.94f))
            .border(if (selected) 1.5.dp else 1.dp, border, shape)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(18.dp)
                .clip(CircleShape)
                .border(1.5.dp, if (selected) VpnMaxColors.Signal else VpnMaxColors.Faint, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            if (selected) {
                Box(Modifier.size(9.dp).clip(CircleShape).background(VpnMaxColors.Signal))
            }
        }
        Column(modifier = Modifier.weight(1f).padding(horizontal = 12.dp)) {
            Text(
                text = plan.name,
                color = VpnMaxColors.Text,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            Text(
                text = planDetail(plan),
                color = VpnMaxColors.Muted,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Column(horizontalAlignment = Alignment.End) {
            Text(
                text = price(plan.priceCup).removeSuffix(" CUP"),
                color = if (selected) VpnMaxColors.Signal else VpnMaxColors.Text,
                fontSize = 17.sp,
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PendingPanel(
    purchase: Purchase,
    email: String?,
    whatsappAdmins: List<AdminWhatsapp>,
    sentAgoSeconds: Long?,
    busy: Boolean,
    onRefresh: () -> Unit,
    onCancel: () -> Unit,
    onBack: (() -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current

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
            val logo = (maxHeight - 270.dp).coerceIn(0.dp, 180.dp)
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
                    SectionLabel("PLAN SOLICITADO #${purchase.id}")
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
            if (!purchase.paymentMethod.isNullOrBlank() || !purchase.paymentRef.isNullOrBlank()) {
                val info = listOfNotNull(
                    purchase.paymentMethod?.let { methodTitle(it) },
                    purchase.paymentRef?.let { "Ref: $it" },
                ).joinToString(" · ")
                Text(
                    text = info,
                    color = VpnMaxColors.Ice,
                    fontSize = 12.sp,
                    fontFamily = VpnMaxMono,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }
            Text(
                text = "Cuando un administrador apruebe tu pago, el plan se activará automáticamente en esta pantalla.",
                color = VpnMaxColors.Muted,
                fontSize = 12.sp,
                lineHeight = 17.sp,
                modifier = Modifier.padding(top = 8.dp),
            )

            if (whatsappAdmins.isNotEmpty()) {
                Spacer(Modifier.height(10.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    whatsappAdmins.forEach { wa ->
                        val shape = RoundedCornerShape(10.dp)
                        val m = purchase.paymentMethod?.let { methodTitle(it) } ?: "Manual"
                        val msg = "Hola, soy ${email ?: "usuario"}. Envié solicitud #${purchase.id} para \"${purchase.plan}\" (${price(purchase.priceCup)}) por $m. Ref: ${purchase.paymentRef ?: "—"}."
                        Box(
                            modifier = Modifier
                                .clip(shape)
                                .background(VpnMaxColors.Signal.copy(alpha = 0.12f))
                                .border(1.dp, VpnMaxColors.Signal.copy(alpha = 0.45f), shape)
                                .clickable { openWhatsapp(context, wa.phone, msg) }
                                .padding(horizontal = 12.dp, vertical = 7.dp),
                        ) {
                            Text(
                                text = "WhatsApp ${wa.name}",
                                color = VpnMaxColors.Signal,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }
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

fun secondsSince(iso: String?, serverNowMillis: Long): Long? =
    PlanTime.parse(iso)?.let { ((serverNowMillis - it.toEpochMilli()) / 1000L).coerceAtLeast(0L) }
