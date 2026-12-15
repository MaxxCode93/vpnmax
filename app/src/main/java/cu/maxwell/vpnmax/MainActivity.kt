package cu.maxwell.vpnmax

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import cu.maxwell.vpnmax.core.crypto.TokenStore
import cu.maxwell.vpnmax.core.network.ApiClient
import cu.maxwell.vpnmax.ui.login.LoginScreen
import cu.maxwell.vpnmax.ui.status.StatusScreen
import cu.maxwell.vpnmax.ui.theme.VpnMaxTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // La app es siempre oscura: iconos claros en las barras aunque el sistema esté en modo claro.
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )

        val tokenStore = TokenStore(applicationContext)
        val api = ApiClient(tokenStore)

        setContent {
            VpnMaxTheme {
                // La sesión vive en EncryptedSharedPreferences: si hay token, no se vuelve a pedir contraseña.
                var token by remember { mutableStateOf(tokenStore.access()) }

                // Si el servidor rechaza definitivamente la sesión (refresh inválido), volvemos al login.
                DisposableEffect(Unit) {
                    api.onSessionExpired = { token = null }
                    onDispose { api.onSessionExpired = null }
                }

                Crossfade(
                    targetState = token == null,
                    animationSpec = tween(350),
                    label = "screen",
                ) { loggedOut ->
                    if (loggedOut) {
                        LoginScreen(
                            api = api,
                            tokenStore = tokenStore,
                            onLoggedIn = { token = tokenStore.access() },
                        )
                    } else {
                        StatusScreen(
                            api = api,
                            tokenStore = tokenStore,
                            onLogout = { token = null },
                        )
                    }
                }
            }
        }
    }
}
