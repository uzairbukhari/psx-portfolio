package app.sipwise.widget

import android.content.Context
import androidx.glance.appwidget.updateAll
import app.sipwise.data.SecureStorage
import app.sipwise.model.moneyShort
import app.sipwise.network.ApiJson
import app.sipwise.ui.TodayUi
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import java.util.Locale

/** What the widget shows, already formatted. [worth] and [sip] stay null unless the person turned amounts on. */
@Serializable
data class WidgetSnapshot(
    val market: String? = null,
    val worth: String? = null,
    val sip: String? = null,
)

private const val KEY = "widget.snapshot"

/** The widget's text, sealed with the Android Keystore like the session token, so another app cannot read it. */
class WidgetStore(context: Context) {
    private val secure = SecureStorage(context)

    fun read(): WidgetSnapshot = secure.get(KEY)?.let { runCatching { ApiJson.decodeFromString(WidgetSnapshot.serializer(), it) }.getOrNull() } ?: WidgetSnapshot()

    fun write(snapshot: WidgetSnapshot) = secure.put(KEY, ApiJson.encodeToString(WidgetSnapshot.serializer(), snapshot))

    fun clear() = secure.remove(KEY)
}

object WidgetUpdater {
    /** Builds the snapshot from what Today already loaded and redraws the widget. Amounts are included only when [amounts]. */
    suspend fun publish(
        context: Context,
        ui: TodayUi,
        amounts: Boolean,
    ) {
        val index = ui.market?.index
        val market =
            index?.let {
                val sign = if (it.changePercent >= 0) "+" else ""
                "KSE-100 ${String.format(Locale.US, "%,.0f", it.close)} ($sign${String.format(Locale.US, "%.2f", it.changePercent)}%)"
            }
        val worth = if (amounts) ui.overview?.total?.value?.let(::moneyShort) else null
        val sip = if (amounts) ui.sip?.hero?.status else null
        withContext(Dispatchers.Default) { WidgetStore(context).write(WidgetSnapshot(market, worth, sip)) }
        SipwiseWidget().updateAll(context)
    }

    /** Sign-out or turning amounts off: nothing sensitive stays behind. */
    suspend fun clear(context: Context) {
        withContext(Dispatchers.Default) { WidgetStore(context).clear() }
        SipwiseWidget().updateAll(context)
    }
}
