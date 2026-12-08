package app.sipwise

import android.content.Context
import android.content.Intent
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import androidx.core.net.toUri

private class ShortcutSpec(val id: String, val host: String, val label: Int, val longLabel: Int)

private val specs =
    listOf(
        ShortcutSpec("add", "add", R.string.shortcut_add, R.string.shortcut_add_long),
        ShortcutSpec("import", "import", R.string.shortcut_import, R.string.shortcut_import_long),
        ShortcutSpec("sip", "plan", R.string.shortcut_sip, R.string.shortcut_sip_long),
        ShortcutSpec("today", "today", R.string.shortcut_today, R.string.shortcut_today_long),
    )

/**
 * Long-press shortcuts on the launcher icon. They are deep links (`sipwise://add`), so a locked app asks for the
 * passphrase first and then opens the screen; nothing about the portfolio is stored in a shortcut.
 */
fun publishShortcuts(context: Context) {
    val shortcuts =
        specs.map { spec ->
            ShortcutInfoCompat.Builder(context, spec.id)
                .setShortLabel(context.getString(spec.label))
                .setLongLabel(context.getString(spec.longLabel))
                .setIcon(IconCompat.createWithResource(context, R.drawable.ic_launcher_monochrome))
                .setIntent(Intent(Intent.ACTION_VIEW, "${BuildConfig.DEEP_LINK_SCHEME}://${spec.host}".toUri()).setPackage(context.packageName))
                .build()
        }
    runCatching { ShortcutManagerCompat.setDynamicShortcuts(context, shortcuts) }
}
