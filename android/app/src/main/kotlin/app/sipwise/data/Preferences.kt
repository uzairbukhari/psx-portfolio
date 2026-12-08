package app.sipwise.data

import android.content.Context
import androidx.core.content.edit
import app.sipwise.designsystem.ChartPalette
import app.sipwise.model.AmountMask
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Light, dark, or whatever the phone is set to. */
enum class Appearance(val wire: String) {
    SYSTEM("system"),
    LIGHT("light"),
    DARK("dark"),
    ;

    companion object {
        fun parse(value: String?): Appearance = entries.firstOrNull { it.wire == value } ?: SYSTEM
    }
}

private const val PREFS = "sipwise_prefs"
private const val KEY_APPEARANCE = "appearance"
private const val KEY_CHART_PALETTE = "chartPalette"
private const val KEY_PUSH = "pushEnabled"
private const val KEY_HIDE_AMOUNTS = "hideAmounts"
private const val KEY_ANALYTICS = "analyticsEnabled"
private const val KEY_WIDGET_AMOUNTS = "widgetAmounts"
private const val KEY_FUND_NIGHTLY = "fundNightly"

/** Device preferences (not account data), so they survive sign-out like the Expo app's. */
class Preferences(context: Context) {
    private val prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    private val _appearance = MutableStateFlow(Appearance.parse(prefs.getString(KEY_APPEARANCE, null)))
    val appearance: StateFlow<Appearance> = _appearance.asStateFlow()

    private val _chartPalette = MutableStateFlow(ChartPalette.parse(prefs.getString(KEY_CHART_PALETTE, null)))

    /** Chart colour set, like the web's per-device choice. */
    val chartPalette: StateFlow<ChartPalette> = _chartPalette.asStateFlow()

    fun setChartPalette(value: ChartPalette) {
        prefs.edit { putString(KEY_CHART_PALETTE, value.wire) }
        _chartPalette.value = value
    }

    private val _hideAmounts = MutableStateFlow(prefs.getBoolean(KEY_HIDE_AMOUNTS, false))

    /** Privacy mode: rupee figures show as dots. Per device. */
    val hideAmounts: StateFlow<Boolean> = _hideAmounts.asStateFlow()

    init {
        AmountMask.hidden = _hideAmounts.value
    }

    fun setHideAmounts(value: Boolean) {
        prefs.edit { putBoolean(KEY_HIDE_AMOUNTS, value) }
        _hideAmounts.value = value
        AmountMask.hidden = value
    }

    private val _widgetAmounts = MutableStateFlow(prefs.getBoolean(KEY_WIDGET_AMOUNTS, false))

    /** Whether the home-screen widget may show net worth and SIP progress. Off by default: it then shows public market data only. */
    val widgetAmounts: StateFlow<Boolean> = _widgetAmounts.asStateFlow()

    fun setWidgetAmounts(value: Boolean) {
        prefs.edit { putBoolean(KEY_WIDGET_AMOUNTS, value) }
        _widgetAmounts.value = value
    }

    private val _fundNightly = MutableStateFlow(prefs.getBoolean(KEY_FUND_NIGHTLY, false))

    /** A 9 PM notification that refreshes fund prices when tapped. Off by default; needs notifications allowed. */
    val fundNightly: StateFlow<Boolean> = _fundNightly.asStateFlow()

    fun setFundNightly(value: Boolean) {
        prefs.edit { putBoolean(KEY_FUND_NIGHTLY, value) }
        _fundNightly.value = value
    }

    private val _pushEnabled = MutableStateFlow(prefs.getBoolean(KEY_PUSH, false))
    val pushEnabled: StateFlow<Boolean> = _pushEnabled.asStateFlow()

    private val _analyticsEnabled = MutableStateFlow(prefs.getBoolean(KEY_ANALYTICS, true))

    /** Whether anonymous usage stats are shared. On by default; a per-device switch in More. */
    val analyticsEnabled: StateFlow<Boolean> = _analyticsEnabled.asStateFlow()

    fun setAnalyticsEnabled(value: Boolean) {
        prefs.edit { putBoolean(KEY_ANALYTICS, value) }
        _analyticsEnabled.value = value
    }

    fun setPushEnabled(value: Boolean) {
        prefs.edit { putBoolean(KEY_PUSH, value) }
        _pushEnabled.value = value
    }

    fun setAppearance(value: Appearance) {
        prefs.edit { putString(KEY_APPEARANCE, value.wire) }
        _appearance.value = value
    }
}
