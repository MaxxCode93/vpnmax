package cu.maxwell.vpnmax.core.network

import cu.maxwell.vpnmax.BuildConfig
import cu.maxwell.vpnmax.core.crypto.TokenStore
import java.util.concurrent.TimeUnit
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

/**
 * Cliente HTTP mínimo. F2 añadirá serialización, refresco de token y pinning TLS.
 */
class ApiClient(private val tokenStore: TokenStore) {

    private val json = "application/json".toMediaType()

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    fun post(path: String, body: String): String? {
        val request = Request.Builder()
            .url(BuildConfig.API_BASE_URL + path)
            .post(body.toRequestBody(json))
            .build()

        client.newCall(request).execute().use { response ->
            return response.body?.string()
        }
    }
}
