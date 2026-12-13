package cu.maxwell.vpnmax.core.network

import cu.maxwell.vpnmax.BuildConfig
import cu.maxwell.vpnmax.core.crypto.TokenStore
import java.security.SecureRandom
import java.util.concurrent.TimeUnit
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocketFactory
import javax.net.ssl.TrustManager
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * Cliente HTTP de VPN Max.
 *
 * Sin dominio, la confianza no viene de una CA pública sino del pin SHA-256
 * del certificado del servidor (TlsPinning.API_SHA256). El HostnameVerifier
 * se relaja porque la identidad ya la garantiza el fingerprint.
 */
class ApiClient(private val tokenStore: TokenStore) {

    private val json = "application/json".toMediaType()

    private val client = OkHttpClient.Builder()
        .sslSocketFactory(pinnedSocketFactory(), PinnedTrustManager(TlsPinning.API_SHA256))
        .hostnameVerifier { _, _ -> true }
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .retryOnConnectionFailure(false)
        .build()

    private fun pinnedSocketFactory(): SSLSocketFactory {
        val context = SSLContext.getInstance("TLS")
        context.init(null, arrayOf<TrustManager>(PinnedTrustManager(TlsPinning.API_SHA256)), SecureRandom())
        return context.socketFactory
    }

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

    fun accessToken(): String? = tokenStore.access()
}

class ApiException(val status: Int, val body: String) : Exception("HTTP $status: $body")
