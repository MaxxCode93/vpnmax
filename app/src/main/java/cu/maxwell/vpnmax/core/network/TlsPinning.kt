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
    const val API_SHA256: String = "2A9D5ACFE5D0815B01285BAC5BBA32DDAC7510B990BE405420A8E0114D1800E7"
}
