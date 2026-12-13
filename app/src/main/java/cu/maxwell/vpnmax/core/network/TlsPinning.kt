package cu.maxwell.vpnmax.core.network

/**
 * Pin TLS de la API. Se obtiene del servidor con:
 *
 *   openssl x509 -in /etc/ssl/vpnmax/api.crt -noout -fingerprint -sha256
 *
 * y se copia el hexadecimal (se aceptan "AA:BB:..." o "AABB...").
 * Al renovar el certificado hay que actualizar este valor y publicar la app.
 */
object TlsPinning {
    const val API_SHA256: String = "PENDIENTE"
}
