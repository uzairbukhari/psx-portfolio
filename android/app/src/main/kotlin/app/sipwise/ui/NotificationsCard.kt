package app.sipwise.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import app.sipwise.R
import app.sipwise.SipwiseApp
import app.sipwise.reminders.canPostNotifications

@Composable
fun NotificationsCard(viewModel: PushViewModel) {
    val ui by viewModel.ui.collectAsState()
    val permission =
        rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) viewModel.enable() else viewModel.denied()
        }
    SectionCard(R.string.settings_notifications) {
        if (!ui.available) {
            Text(stringResource(R.string.settings_notifications_unavailable), style = MaterialTheme.typography.bodyMedium)
            return@SectionCard
        }
        Text(stringResource(R.string.settings_notifications_hint), style = MaterialTheme.typography.bodyMedium)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(stringResource(R.string.settings_notifications_switch), style = MaterialTheme.typography.bodyLarge)
            Switch(
                checked = ui.enabled,
                enabled = !ui.busy,
                onCheckedChange = { on ->
                    when {
                        !on -> viewModel.disable()
                        Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                        else -> viewModel.enable()
                    }
                },
            )
        }
        if (ui.enabled) OutlinedButton(onClick = viewModel::test, enabled = !ui.busy) { Text(stringResource(R.string.settings_notifications_test)) }
        ui.notice?.let { Text(stringResource(it), style = MaterialTheme.typography.bodySmall) }
        ui.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
    }
}

/** The per-device switch for anonymous usage stats (feature and screen names only; on by default). */
@Composable
fun AnalyticsCard() {
    val analytics = (LocalContext.current.applicationContext as SipwiseApp).container.analytics
    val preferences = (LocalContext.current.applicationContext as SipwiseApp).container.preferences
    val on by preferences.analyticsEnabled.collectAsState()
    SectionCard(R.string.settings_analytics) {
        Text(stringResource(R.string.settings_analytics_hint), style = MaterialTheme.typography.bodyMedium)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(stringResource(R.string.settings_analytics_switch), style = MaterialTheme.typography.bodyLarge)
            Switch(checked = on, onCheckedChange = analytics::setEnabled)
        }
    }
}

/** SIP-day and zakat reminders: scheduled on the phone, so all they need from the app is permission to notify. */
@Composable
fun RemindersCard() {
    val context = LocalContext.current
    var allowed by remember { mutableStateOf(canPostNotifications(context)) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = it }
    SectionCard(R.string.reminders_card_title) {
        Text(stringResource(R.string.reminders_card_body), style = MaterialTheme.typography.bodyMedium)
        if (allowed) {
            Text(stringResource(R.string.reminders_allowed), style = MaterialTheme.typography.bodySmall)
            val preferences = (context.applicationContext as SipwiseApp).container.preferences
            val nightly by preferences.fundNightly.collectAsState()
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text(stringResource(R.string.reminders_funds_switch), style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f))
                Switch(checked = nightly, onCheckedChange = preferences::setFundNightly)
            }
        } else {
            OutlinedButton(
                onClick = { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) permission.launch(Manifest.permission.POST_NOTIFICATIONS) },
            ) { Text(stringResource(R.string.reminders_allow)) }
        }
    }
}
