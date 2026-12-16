package cu.maxwell.vpnmax.core.vpn

/**
 * Modos de conexión que la app sabe manejar.
 *
 * [id] es un **contrato con el servidor** (`/connection/{id}` y `/connection/protocols`):
 * no se renombra nunca. Para añadir un modo: ver `docs/PLAN_PROTOCOLOS.md`.
 */
enum class VpnProtocol(val id: String, val label: String) {
    /** WireGuard con ofuscación: el modo por defecto y el más resistente a bloqueos. */
    AMNEZIAWG("amneziawg", "AmneziaWG"),

    /** WireGuard estándar: mismo motor, sin parámetros de ofuscación. */
    WIREGUARD("wireguard", "WireGuard"),
    ;

    companion object {
        val DEFAULT = AMNEZIAWG

        fun fromId(id: String?): VpnProtocol? = entries.firstOrNull { it.id == id }
    }
}
