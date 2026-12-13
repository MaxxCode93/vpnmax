package cu.maxwell.vpnmax.core.vpn

/**
 * Configuración AmneziaWG tal como la devuelve la API.
 *
 * Se parsea el fichero `awg-quick` (formato INI muy simple) porque es lo que
 * consume el núcleo del túnel: claves en base64, IP fija del dispositivo y los
 * parámetros de ofuscación (Jc/Jmin/Jmax/S1/S2/H1-H4) que deben coincidir con
 * el servidor.
 */
data class AwgConfig(
    val privateKey: String,
    val address: String,
    val dns: List<String>,
    val mtu: Int?,
    val obfuscation: Map<String, String>,
    val serverPublicKey: String,
    val endpointHost: String,
    val endpointPort: Int,
    val keepalive: Int,
    val allowedIps: List<String>,
) {

    /** Texto listo para escribir en un fichero .conf (respaldo/manual). */
    fun toFile(): String = buildString {
        appendLine("[Interface]")
        appendLine("PrivateKey = $privateKey")
        appendLine("Address = $address")
        if (dns.isNotEmpty()) appendLine("DNS = ${dns.joinToString(", ")}")
        if (mtu != null) appendLine("MTU = $mtu")
        obfuscation.forEach { (key, value) -> appendLine("$key = $value") }
        appendLine()
        appendLine("[Peer]")
        appendLine("PublicKey = $serverPublicKey")
        appendLine("Endpoint = $endpointHost:$endpointPort")
        appendLine("AllowedIPs = ${allowedIps.joinToString(", ")}")
        if (keepalive > 0) appendLine("PersistentKeepalive = $keepalive")
    }

    companion object {
        private val OBFUSCATION_KEYS = setOf("Jc", "Jmin", "Jmax", "S1", "S2", "H1", "H2", "H3", "H4")

        fun parse(raw: String): AwgConfig {
            var section = ""
            val values = mutableMapOf<String, String>()

            raw.lineSequence().forEach { line ->
                val clean = line.trim()
                when {
                    clean.isEmpty() || clean.startsWith("#") -> Unit
                    clean.startsWith("[") -> section = clean.trim('[', ']').lowercase()
                    else -> {
                        val key = clean.substringBefore('=', "").trim()
                        val value = clean.substringAfter('=', "").trim()
                        if (key.isNotEmpty()) values["$section.$key"] = value
                    }
                }
            }

            fun get(section: String, key: String): String? = values["$section.$key"]

            val endpoint = get("peer", "Endpoint") ?: error("Falta Endpoint en la config")
            val host = endpoint.substringBeforeLast(':')
            val port = endpoint.substringAfterLast(':').toIntOrNull() ?: 51820

            return AwgConfig(
                privateKey = get("interface", "PrivateKey") ?: error("Falta PrivateKey"),
                address = get("interface", "Address") ?: error("Falta Address"),
                dns = get("interface", "DNS")?.split(',')?.map { it.trim() }?.filter { it.isNotEmpty() }
                    ?: emptyList(),
                mtu = get("interface", "MTU")?.toIntOrNull(),
                obfuscation = OBFUSCATION_KEYS
                    .mapNotNull { key -> get("interface", key)?.let { key to it } }
                    .toMap(),
                serverPublicKey = get("peer", "PublicKey") ?: error("Falta PublicKey del servidor"),
                endpointHost = host,
                endpointPort = port,
                keepalive = get("peer", "PersistentKeepalive")?.toIntOrNull() ?: 0,
                allowedIps = get("peer", "AllowedIPs")?.split(',')?.map { it.trim() }
                    ?.filter { it.isNotEmpty() } ?: emptyList(),
            )
        }
    }
}
