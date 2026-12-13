package cu.maxwell.vpnmax.core.network

import cu.maxwell.vpnmax.BuildConfig
import cu.maxwell.vpnmax.core.crypto.TokenStore
import java.util.concurrent.TimeUnit
import okhttp3.CertificatePinner
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject

/**
 * Cliente HTTP de VPN Max.
 *
 * La confianza TLS no se parchea a mano: la resuelve Android con
 * `network_security_config.xml`, que solo acepta el certificado de la API
 * (res/raw/api_cert.pem) además del almacén del sistema. Encima va un
 * `CertificatePinner` con la clave pública del servidor: si alguien presenta
 * otro certificado, OkHttp corta antes de enviar nada.
 */
class ApiClient(private val tokenStore: TokenStore) {

    private val json = "application/json".toMediaType()

    private val client = OkHttpClient.Builder()
        .certificatePinner(
            CertificatePinner.Builder()
                // SHA-256 de la clave pública del certificado de la API (SPKI).
                .add(TlsPinning.API_HOST, "sha256/${TlsPinning.API_SPKI_SHA256}")
                .build(),
        )
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    fun postRaw(path: String, body: String, token: String? = null): String? {
        val builder = Request.Builder()
            .url(BuildConfig.API_BASE_URL + path)
            .post(body.toRequestBody(json))

        if (token != null) {
            builder.header("Authorization", "Bearer $token")
        }

        client.newCall(builder.build()).execute().use { response ->
            if (!response.isSuccessful) {
                throw ApiException(response.code, response.body?.string().orEmpty())
            }
            return response.body?.string()
        }
    }

    fun getRaw(path: String, token: String? = null): String? {
        val builder = Request.Builder()
            .url(BuildConfig.API_BASE_URL + path)
            .get()

        if (token != null) {
            builder.header("Authorization", "Bearer $token")
        }

        client.newCall(builder.build()).execute().use { response ->
            if (!response.isSuccessful) {
                throw ApiException(response.code, response.body?.string().orEmpty())
            }
            return response.body?.string()
        }
    }

    /** POST /auth/login. Guarda solo los tokens; la contraseña no se persiste. */
    fun login(email: String, password: String): Session {
        val payload = JSONObject()
            .put("email", email)
            .put("password", password)
            .toString()
        val body = postRaw("/auth/login", payload) ?: throw ApiException(0, "Respuesta vacía del servidor")
        val parsed = JSONObject(body)
        return Session(parsed.getString("access"), parsed.getString("refresh"))
    }

    /** GET /me: correo, plan y caducidad de la suscripción. */
    fun me(): Account {
        val token = tokenStore.access() ?: throw ApiException(401, "Sin sesión")
        val body = getRaw("/me", token) ?: throw ApiException(0, "Respuesta vacía del servidor")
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
        )
    }

    /** GET /connection/profile: devuelve el .ovpn ya personalizado. */
    fun profile(device: String = "android"): String {
        val token = tokenStore.access() ?: throw ApiException(401, "Sin sesión")
        return getRaw("/connection/profile?device=$device", token)
            ?: throw ApiException(0, "Respuesta vacía del servidor")
    }

    /** GET /connection/amneziawg: config del túnel para ESTE dispositivo. */
    fun amneziawgConfig(device: String = "android"): String {
        val token = tokenStore.access() ?: throw ApiException(401, "Sin sesión")
        return getRaw("/connection/amneziawg?device=$device", token)
            ?: throw ApiException(0, "Respuesta vacía del servidor")
    }

    fun accessToken(): String? = tokenStore.access()

    private fun textOrNull(json: JSONObject, key: String): String? =
        if (json.isNull(key)) null else json.optString(key).ifEmpty { null }
}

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
)

class ApiException(val status: Int, val body: String) : Exception("HTTP $status: $body")
