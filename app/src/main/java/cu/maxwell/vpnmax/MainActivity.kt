package cu.maxwell.vpnmax

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import cu.maxwell.vpnmax.ui.login.LoginScreen
import cu.maxwell.vpnmax.ui.theme.VpnMaxTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            VpnMaxTheme {
                LoginScreen()
            }
        }
    }
}
