package cu.maxwell.vpnmax.core.network

import java.security.MessageDigest
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.X509TrustManager

/**
 * Acepta una única identidad TLS: el certificado del servidor cuyo SHA-256
 * coincide con el pin embebido en la app. Sin dominio no hay CA pública que
 * valga, así que el pin ES la validación. Cualquier otro certificado (MITM,
 * proxy, wifi hostil) se rechaza con CertificateException.
 */
class PinnedTrustManager(private val sha256Hex: String) : X509TrustManager {

    override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) = Unit

    override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {
        val leaf = chain?.firstOrNull() ?: throw CertificateException("Cadena de certificados vacía")
        val digest = MessageDigest.getInstance("SHA-256").digest(leaf.encoded)
        val hex = digest.joinToString(separator = "") { "%02X".format(it) }

        if (!hex.equals(sha256Hex.replace(":", ""), ignoreCase = true)) {
            throw CertificateException("Certificado del servidor no coincide con el pin")
        }
    }

    override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}
