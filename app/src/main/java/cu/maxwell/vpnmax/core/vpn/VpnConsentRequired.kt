package cu.maxwell.vpnmax.core.vpn

import android.content.Intent

/**
 * El motor necesita que el usuario acepte el diálogo de VPN del sistema antes de conectar.
 * La pantalla lanza [intent], y si el usuario acepta vuelve a llamar a `connect` con la misma config.
 */
class VpnConsentRequired(val intent: Intent) : Exception("Falta el permiso de VPN del sistema")

/** El túnel no llegó a subir en el tiempo esperado (credenciales, red o servidor). */
class TunnelTimeout : Exception("El túnel no subió a tiempo")
