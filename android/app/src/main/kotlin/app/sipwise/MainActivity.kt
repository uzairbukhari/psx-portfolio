package app.sipwise

import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.sipwise.data.Appearance
import app.sipwise.designsystem.SipwiseTheme
import app.sipwise.model.parseDeepLink
import app.sipwise.model.pushTarget

class MainActivity : FragmentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // Keep the decrypted portfolio out of the recents thumbnail.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) setRecentsScreenshotEnabled(false)
        val preferences = (application as SipwiseApp).container.preferences
        handleLink(intent)
        setContent {
            val appearance by preferences.appearance.collectAsStateWithLifecycle()
            val dark =
                when (appearance) {
                    Appearance.SYSTEM -> isSystemInDarkTheme()
                    Appearance.LIGHT -> false
                    Appearance.DARK -> true
                }
            val chartPalette by preferences.chartPalette.collectAsStateWithLifecycle()
            SipwiseTheme(darkTheme = dark, chartPalette = chartPalette) {
                // One themed surface under every screen, so text outside a Scaffold still follows light and dark.
                Surface(Modifier.fillMaxSize()) { SipwiseRoot() }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleLink(intent)
    }

    /** A `sipwise://` link or a tapped notification waits in the container until the unlocked app can open it. */
    private fun handleLink(intent: Intent?) {
        sharedPdf(intent)?.let {
            (application as SipwiseApp).container.pendingStatement.value = it.toString()
            return
        }
        val data = intent?.data
        val target =
            if (data != null) parseDeepLink(data.host.takeUnless { data.scheme == "https" }, data.pathSegments.orEmpty()) else pushTarget(intent?.getStringExtra("kind"))
        if (target != null) (application as SipwiseApp).container.pendingLink.value = target
    }

    /** A PDF sent to the app from a share sheet, or opened with it from a file manager or a mail app. */
    @Suppress("DEPRECATION")
    private fun sharedPdf(intent: Intent?): Uri? {
        if (intent == null) return null
        val isPdf = intent.type == "application/pdf"
        return when {
            intent.action == Intent.ACTION_SEND && isPdf ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                } else {
                    intent.getParcelableExtra(Intent.EXTRA_STREAM)
                }
            intent.action == Intent.ACTION_VIEW && isPdf -> intent.data
            else -> null
        }
    }
}
