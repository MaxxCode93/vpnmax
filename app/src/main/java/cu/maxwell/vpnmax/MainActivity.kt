package cu.maxwell.vpnmax

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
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
        enableEdgeToEdge()

        val tokenStore = TokenStore(applicationContext)
        val api = ApiClient(tokenStore)

        setContent {
            VpnMaxTheme {
                // La sesión vive en EncryptedSharedPreferences: si hay token, no se vuelve a pedir contraseña.
                var token by remember { mutableStateOf(tokenStore.access()) }

                if (token == null) {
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
