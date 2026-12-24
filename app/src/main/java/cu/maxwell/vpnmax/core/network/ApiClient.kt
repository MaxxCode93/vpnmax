package cu.maxwell.vpnmax.core.network

import android.os.Handler
import android.os.Looper
import cu.maxwell.vpnmax.BuildConfig
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.vpn.VpnProtocol
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Base64
import java.util.concurrent.TimeUnit
import okhttp3.CertificatePinner
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONObject

/**
 * Cliente HTTP de VPN Max.
 *
 * La confianza TLS no se parchea a mano: la resuelve Android con
 * `network_security_config.xml`, que solo acepta el certificado de la API
 * (res/raw/api_cert.pem) además del almacén del sistema. Encima va un
 * `CertificatePinner` con la clave pública del servidor: si alguien presenta
 * otro certificado, OkHttp corta antes de enviar nada.
 *
 * Sesión: el token de acceso dura poco (60 min en el backend). El cliente lo
 * renueva solo con el refresh token —antes de que venza y, si aun así el
 * servidor responde 401, una vez más— y únicamente cierra la sesión cuando el
 * servidor rechaza el refresh token. Un fallo de red nunca cierra la sesión.
 */
class ApiClient(private val tokenStore: TokenStore) {

    /** Se invoca en el hilo principal cuando el servidor rechazó la sesión de forma definitiva. */
    @Volatile
    var onSessionExpired: (() -> Unit)? = null

    private val json = "application/json".toMediaType()
    private val refreshLock = Any()

    /** Servidor − dispositivo, en ms. Se aprende de la cabecera `Date` de cada respuesta. */
    @Volatile
    private var clockOffsetMs: Long = 0L

    private val client = OkHttpClient.Builder()
        .certificatePinner(
            CertificatePinner.Builder()
                // SHA-256 de la clave pública del certificado de la API (SPKI).
                .add(TlsPinning.API_HOST, "sha256/${TlsPinning.API_SPKI_SHA256}")
                .build(),
        )
        .addInterceptor(
            Interceptor { chain ->
                val response = chain.proceed(chain.request())
                response.header("Date")?.let { learnClock(it) }
                response
            },
        )
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    /** Hora actual según el servidor: los vencimientos no dependen del reloj del teléfono. */
    fun serverNowMillis(): Long = System.currentTimeMillis() + clockOffsetMs

    /** POST /auth/login. Guarda solo los tokens; la contraseña no se persiste. */
    fun login(email: String, password: String): Session {
        val payload = JSONObject()
            .put("email", email)
            .put("password", password)
            .toString()
        val request = Request.Builder()
            .url(BuildConfig.API_BASE_URL + "/auth/login")
            .post(payload.toRequestBody(json))
            .build()
        val body = readBody(call(request)) ?: throw ApiException(0, "")
        val parsed = JSONObject(body)
        return Session(parsed.getString("access"), parsed.getString("refresh"))
    }

    /** POST /auth/register: crea la cuenta y deja la sesión iniciada (mismo par de tokens que el login). */
    fun register(email: String, password: String): Session {
        val payload = JSONObject().put("email", email).put("password", password).toString()
        val request = Request.Builder()
            .url(BuildConfig.API_BASE_URL + "/auth/register")
            .post(payload.toRequestBody(json))
            .build()
        val body = readBody(call(request)) ?: throw ApiException(0, "")
        val parsed = JSONObject(body)
        return Session(parsed.getString("access"), parsed.getString("refresh"))
    }

    /** GET /plans: catálogo visible (público, no requiere sesión). */
    fun plans(): List<Plan> {
        val request = Request.Builder().url(BuildConfig.API_BASE_URL + "/plans").get().build()
        val body = readBody(call(request)) ?: throw ApiException(0, "")
        val array = JSONArray(body)
        return (0 until array.length()).map { i ->
            val o = array.getJSONObject(i)
            Plan(
                id = o.getInt("id"),
                name = o.getString("name"),
                days = o.getInt("days"),
                trafficGb = o.getInt("traffic_gb"),
                maxDevices = o.getInt("max_devices"),
                priceCup = o.getInt("price_cup"),
            )
        }.sortedBy { it.priceCup }
    }

    /** GET /purchases/payment-options: cuentas BANDEC/BPA/Saldo y WhatsApp de admins. */
    fun paymentOptions(): PaymentOptions {
        val body = authed { token -> get("/purchases/payment-options", token) }
            ?: return PaymentOptions(accounts = emptyList(), whatsappAdmins = emptyList())
        val o = JSONObject(body)
        val accArr = o.optJSONArray("accounts") ?: JSONArray()
        val accounts = (0 until accArr.length()).map { i ->
            val a = accArr.getJSONObject(i)
            PaymentAccount(
                id = a.getInt("id"),
                method = a.getString("method"),
                label = a.getString("label"),
                accountNumber = a.getString("account_number"),
                holderName = textOrNull(a, "holder_name"),
                instructions = textOrNull(a, "instructions"),
            )
        }
        val waArr = o.optJSONArray("whatsapp_admins") ?: JSONArray()
        val whatsapps = (0 until waArr.length()).map { i ->
            val w = waArr.getJSONObject(i)
            AdminWhatsapp(
                id = w.getInt("id"),
                name = w.getString("name"),
                phone = w.getString("phone"),
            )
        }
        return PaymentOptions(
            proofMethodEnabled = o.optBoolean("proof_method_enabled", true),
            whatsappMethodEnabled = o.optBoolean("whatsapp_method_enabled", true),
            accounts = accounts,
            whatsappAdmins = whatsapps,
        )
    }

    /** POST /purchases/web: envía solicitud con método, referencia y captura del SMS. */
    fun requestPurchaseWithProof(
        planId: Int,
        paymentMethod: String,
        paymentRef: String,
        contact: String?,
        proofBytes: ByteArray,
        proofMime: String,
        proofFilename: String,
    ): Purchase {
        val multipart = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("plan_id", planId.toString())
            .addFormDataPart("payment_method", paymentMethod)
            .addFormDataPart("payment_ref", paymentRef.trim())
            .apply {
                if (!contact.isNullOrBlank()) addFormDataPart("contact", contact.trim())
            }
            .addFormDataPart(
                "proof",
                proofFilename,
                proofBytes.toRequestBody(proofMime.toMediaType()),
            )
            .build()

        val body = authed { token ->
            Request.Builder()
                .url(BuildConfig.API_BASE_URL + "/purchases/web")
                .post(multipart)
                .header("Authorization", "Bearer $token")
                .build()
        } ?: throw ApiException(0, "")
        return parsePurchase(JSONObject(body))
    }

    /** POST /purchases: pide un plan; un admin lo aprobará a mano. */
    fun requestPurchase(planId: Int, contact: String?): Purchase {
        val payload = JSONObject().put("plan_id", planId)
        if (!contact.isNullOrBlank()) payload.put("contact", contact.trim())
        val body = authed { token ->
            Request.Builder()
                .url(BuildConfig.API_BASE_URL + "/purchases")
                .post(payload.toString().toRequestBody(json))
                .header("Authorization", "Bearer $token")
                .build()
        } ?: throw ApiException(0, "")
        return parsePurchase(JSONObject(body))
    }

    /** DELETE /purchases/{id}: cancela una solicitud pendiente propia. */
    fun cancelPurchase(id: Int) {
        authed { token ->
            Request.Builder()
                .url(BuildConfig.API_BASE_URL + "/purchases/$id")
                .delete()
                .header("Authorization", "Bearer $token")
                .build()
        }
    }

    /** GET /purchases: últimas solicitudes (la más reciente primero). */
    fun purchases(): List<Purchase> {
        val body = authed { token -> get("/purchases", token) } ?: return emptyList()
        val array = JSONArray(body)
        return (0 until array.length()).map { parsePurchase(array.getJSONObject(it)) }
    }

    private fun parsePurchase(o: JSONObject) = Purchase(
        id = o.getInt("id"),
        planId = o.getInt("plan_id"),
        plan = o.getString("plan"),
        priceCup = o.getInt("price_cup"),
        status = o.getString("status"),
        createdAt = textOrNull(o, "created_at"),
        adminNote = textOrNull(o, "admin_note"),
        paymentMethod = textOrNull(o, "payment_method"),
        paymentRef = textOrNull(o, "payment_ref"),
    )

    /** GET /me: correo, plan, consumo, vencimiento y dispositivos. */
    fun me(): Account {
        val body = authed { token -> get("/me", token) } ?: throw ApiException(0, "")
        val parsed = JSONObject(body)
        return Account(
            email = parsed.optString("email"),
            plan = textOrNull(parsed, "plan"),
            expiresAt = textOrNull(parsed, "expires_at"),
            trafficGb = if (parsed.isNull("traffic_gb")) null else parsed.optInt("traffic_gb"),
            usedGb = if (parsed.isNull("used_gb")) null else parsed.optDouble("used_gb"),
            remainingGb = if (parsed.isNull("remaining_gb")) null else parsed.optDouble("remaining_gb"),
            unlimited = parsed.optBoolean("unlimited", false),
            maxDevices = if (parsed.isNull("max_devices")) null else parsed.optInt("max_devices"),
            // Ausente en backends anteriores: la interfaz lo tolera.
            devicesUsed = if (parsed.isNull("devices_used")) null else parsed.optInt("devices_used"),
            pendingPurchase = parsed.optJSONObject("pending_purchase")?.let { parsePurchase(it) },
        )
    }

    /**
     * GET /connection/{modo}: config del túnel para ESTE dispositivo en el modo elegido.
     * El dispositivo es el mismo en todos los modos (un plan = un dispositivo).
     */
    fun connectionConfig(protocol: VpnProtocol, device: String = "android"): String =
        authed { token -> get("/connection/${protocol.id}?device=$device", token) }
            ?: throw ApiException(0, "")

    /** GET /connection/protocols: ids de los modos que el servidor ofrece ahora. */
    fun protocols(): List<String> {
        val body = authed { token -> get("/connection/protocols", token) } ?: throw ApiException(0, "")
        val array = JSONArray(body)
        return List(array.length()) { array.getJSONObject(it).getString("id") }
    }

    /** GET /app/version: última versión disponible del APK y si es obligatoria. */
    fun fetchAppVersion(): AppVersionInfo? {
        val request = Request.Builder()
            .url(BuildConfig.API_BASE_URL + "/app/version")
            .get()
            .build()
        val body = readBody(call(request)) ?: return null
        val obj = JSONObject(body)
        return AppVersionInfo(
            latestVersionCode = obj.optInt("latest_version_code", 1),
            latestVersionName = obj.optString("latest_version_name", "0.1.0"),
            minSupportedVersionCode = obj.optInt("min_supported_version_code", 1),
            apkDownloadUrl = obj.optString("apk_download_url", ""),
            releaseNotes = obj.optString("release_notes", ""),
        )
    }

    fun accessToken(): String? = tokenStore.access()

    // ------------------------------------------------------------ sesión

    /** Ejecuta una petición autenticada, renovando el token si hace falta. */
    private fun authed(build: (token: String) -> Request): String? {
        var token = freshAccess()
        var response = call(build(token))
        if (response.code == 401) {
            response.close()
            token = renew(token) ?: throw sessionGone()
            response = call(build(token))
            if (response.code == 401) {
                // Con un token recién emitido sigue rechazado: la cuenta ya no es válida.
                response.close()
                expire()
                throw sessionGone()
            }
        }
        return readBody(response)
    }

    /** Devuelve un token de acceso vigente; lo renueva por adelantado si le queda poco. */
    private fun freshAccess(): String {
        val access = tokenStore.access() ?: throw sessionGone()
        if (!expiresWithin(access, PROACTIVE_RENEW_SECONDS)) return access

        val renewed: String? = try {
            renew(access)
        } catch (e: Exception) {
            // Fallo transitorio (sin red, 5xx): si el token aún sirve se usa; si no, se informa.
            if (expiresWithin(access, 0)) throw e
            return access
        }
        return renewed ?: throw sessionGone()
    }

    /**
     * Canjea el refresh token por un par nuevo.
     * - Devuelve el token nuevo, o `null` si el servidor rechazó la sesión (ya se limpió y avisó).
     * - Lanza si fue un fallo transitorio, para NO cerrar la sesión por falta de red.
     */
    private fun renew(stale: String): String? = synchronized(refreshLock) {
        // Si otro hilo ya renovó mientras esperábamos el candado, se reutiliza su token.
        val current = tokenStore.access()
        if (current != null && current != stale) return@synchronized current

        val refresh = tokenStore.refresh()
        if (refresh == null) {
            expire()
            return@synchronized null
        }

        val request = Request.Builder()
            .url(BuildConfig.API_BASE_URL + "/auth/refresh")
            .post("{}".toRequestBody(json))
            .header("Authorization", "Bearer $refresh")
            .build()

        call(request).use { r ->
            // En OkHttp 5 el body de la respuesta ya es no nulo.
            val text = r.body.string()
            when {
                r.isSuccessful -> {
                    val parsed = JSONObject(text)
                    val access = parsed.getString("access")
                    tokenStore.save(access, parsed.getString("refresh"))
                    access
                }
                r.code == 401 || r.code == 403 -> {
                    expire()
                    null
                }
                else -> throw ApiException(r.code, text)
            }
        }
    }

    /** Sesión terminada de verdad: se borran los tokens y se avisa a la interfaz. */
    private fun expire() {
        tokenStore.clear()
        Handler(Looper.getMainLooper()).post { onSessionExpired?.invoke() }
    }

    private fun sessionGone() = ApiException(401, """{"detail":"Sesión caducada"}""")

    /** ¿El JWT vence dentro de `seconds`? Usa la hora del servidor, no la del teléfono. */
    private fun expiresWithin(jwt: String, seconds: Long): Boolean {
        val exp = runCatching {
            val payload = Base64.getUrlDecoder().decode(jwt.split('.')[1])
            JSONObject(String(payload, Charsets.UTF_8)).getLong("exp")
        }.getOrNull() ?: return false
        return exp - serverNowMillis() / 1000 <= seconds
    }

    // ------------------------------------------------------------ http

    private fun get(path: String, token: String): Request =
        Request.Builder()
            .url(BuildConfig.API_BASE_URL + path)
            .get()
            .header("Authorization", "Bearer $token")
            .build()

    private fun call(request: Request): Response = client.newCall(request).execute()

    private fun readBody(response: Response): String? = response.use { r ->
        val text = r.body.string()
        if (!r.isSuccessful) throw ApiException(r.code, text)
        text
    }

    private fun learnClock(dateHeader: String) {
        val server = runCatching {
            ZonedDateTime.parse(dateHeader, DateTimeFormatter.RFC_1123_DATE_TIME)
                .toInstant()
                .toEpochMilli()
        }.getOrNull() ?: return
        clockOffsetMs = server - System.currentTimeMillis()
    }

    private fun textOrNull(json: JSONObject, key: String): String? =
        if (json.isNull(key)) null else json.optString(key).ifEmpty { null }

    private companion object {
        /** Se renueva el token cuando le quedan menos de 2 minutos. */
        const val PROACTIVE_RENEW_SECONDS = 120L
    }
}

data class AppVersionInfo(
    val latestVersionCode: Int,
    val latestVersionName: String,
    val minSupportedVersionCode: Int,
    val apkDownloadUrl: String,
    val releaseNotes: String,
)

data class Session(val access: String, val refresh: String)

data class Account(
    val email: String,
    val plan: String?,
    val expiresAt: String?,
    val trafficGb: Int?,
    val usedGb: Double?,
    val remainingGb: Double?,
    val unlimited: Boolean = false,
    val maxDevices: Int? = null,
    val devicesUsed: Int? = null,
    /** Solicitud de compra esperando a un administrador, si la hay. */
    val pendingPurchase: Purchase? = null,
)

data class Plan(
    val id: Int,
    val name: String,
    val days: Int,
    /** 0 = sin límite de tráfico. */
    val trafficGb: Int,
    val maxDevices: Int,
    val priceCup: Int,
)

/** `status`: pending, approved, rejected o cancelled. */
data class PaymentAccount(
    val id: Int,
    val method: String,
    val label: String,
    val accountNumber: String,
    val holderName: String?,
    val instructions: String?,
)

data class AdminWhatsapp(
    val id: Int,
    val name: String,
    val phone: String,
)

data class PaymentOptions(
    val proofMethodEnabled: Boolean = true,
    val whatsappMethodEnabled: Boolean = true,
    val accounts: List<PaymentAccount>,
    val whatsappAdmins: List<AdminWhatsapp>,
)

data class Purchase(
    val id: Int,
    val planId: Int,
    val plan: String,
    val priceCup: Int,
    val status: String,
    val createdAt: String?,
    val adminNote: String?,
    val paymentMethod: String? = null,
    val paymentRef: String? = null,
)

/**
 * Error HTTP de la API. El mensaje NO incluye el cuerpo de la respuesta (podría
 * traer datos técnicos); para mostrar algo al usuario se usa [UserMessages].
 */
class ApiException(val status: Int, val body: String) : Exception("HTTP $status") {
    /** Texto `detail` del backend cuando viene como cadena. */
    val detail: String? = runCatching { JSONObject(body).opt("detail") as? String }
        .getOrNull()
        ?.takeIf { it.isNotBlank() }
}
