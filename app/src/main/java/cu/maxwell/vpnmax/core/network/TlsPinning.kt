package cu.maxwell.vpnmax.core.network

/**
 * Pin TLS de la API.
 *
 * `API_SPKI_SHA256` es el SHA-256 (base64) de la clave pública del certificado
 * del servidor, que es lo que espera OkHttp en `CertificatePinner`:
 *
 *   openssl x509 -in /etc/ssl/vpnmax/api.crt -pubkey -noout \
 *     | openssl pkey -pubin -outform der | openssl dgst -sha256 -binary | openssl enc -base64
 *
 * El certificado completo también vive en `res/raw/api_cert.pem` y es el que
 * Android acepta en `network_security_config.xml`. Al renovarlo hay que
 * actualizar los dos y publicar la app.
 */
object TlsPinning {
    const val API_HOST: String = "186.242.208.72"
    const val API_SPKI_SHA256: String = "KbLgd33PFhorPwlJgFZAJ9AnLCaZhWsqvKv8tU0hnDk="
}
