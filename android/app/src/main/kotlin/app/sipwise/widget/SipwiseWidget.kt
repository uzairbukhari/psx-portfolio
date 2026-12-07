package app.sipwise.widget

import android.content.Context
import android.content.Intent
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.glance.GlanceId
import androidx.glance.GlanceModifier
import androidx.glance.GlanceTheme
import androidx.glance.action.clickable
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetReceiver
import androidx.glance.appwidget.action.actionStartActivity
import androidx.glance.appwidget.provideContent
import androidx.glance.background
import androidx.glance.layout.Column
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.padding
import androidx.glance.text.FontWeight
import androidx.glance.text.Text
import androidx.glance.text.TextStyle
import app.sipwise.MainActivity
import app.sipwise.R

/** The home-screen widget: market data from public sources, plus amounts only when the person opted in. */
class SipwiseWidget : GlanceAppWidget() {
    override suspend fun provideGlance(
        context: Context,
        id: GlanceId,
    ) {
        val snapshot = WidgetStore(context).read()
        provideContent { GlanceTheme { WidgetContent(context, snapshot) } }
    }
}

@Composable
private fun WidgetContent(
    context: Context,
    snapshot: WidgetSnapshot,
) {
    val colors = GlanceTheme.colors
    Column(
        GlanceModifier.fillMaxSize().background(colors.background).padding(12.dp).clickable(actionStartActivity(Intent(context, MainActivity::class.java))),
    ) {
        Text(context.getString(R.string.widget_title), style = TextStyle(color = colors.primary, fontSize = 12.sp, fontWeight = FontWeight.Medium))
        if (snapshot.worth != null) {
            Text(snapshot.worth, style = TextStyle(color = colors.onBackground, fontSize = 22.sp, fontWeight = FontWeight.Bold))
        }
        snapshot.market?.let { Text(it, style = TextStyle(color = colors.onBackground, fontSize = 13.sp)) }
        snapshot.sip?.let { Text(it, style = TextStyle(color = colors.onBackground, fontSize = 13.sp)) }
        if (snapshot.worth == null && snapshot.sip == null) {
            Text(context.getString(R.string.widget_open), style = TextStyle(color = colors.onBackground, fontSize = 12.sp))
        }
    }
}

class SipwiseWidgetReceiver : GlanceAppWidgetReceiver() {
    override val glanceAppWidget: GlanceAppWidget = SipwiseWidget()
}
