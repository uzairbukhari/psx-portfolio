package app.sipwise.reminders

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.work.CoroutineWorker
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import app.sipwise.R
import app.sipwise.model.ReminderSpec
import app.sipwise.model.RemindersReply
import app.sipwise.model.reminderSpecs
import app.sipwise.network.ApiJson
import app.sipwise.session.EngineClient
import app.sipwise.session.EngineException
import app.sipwise.session.EngineFailures
import java.time.Duration
import java.time.LocalDateTime
import java.time.LocalTime
import java.util.concurrent.TimeUnit

const val REMINDERS_CHANNEL = "reminders"
private const val NINE = 9
private val KNOWN_IDS = listOf("sip", "zakat-due", "zakat-cz50", "zakat-ramadan")
private const val FUNDS_ID = "funds-nightly"
private const val NIGHT = 21
private const val KEY_ID = "id"
private const val KEY_TITLE = "title"
private const val KEY_BODY = "body"
private const val KEY_KIND = "kind"

fun ensureReminderChannel(context: Context) {
    val manager = context.getSystemService(NotificationManager::class.java)
    val channel =
        NotificationChannel(REMINDERS_CHANNEL, context.getString(R.string.reminders_channel_name), NotificationManager.IMPORTANCE_DEFAULT)
            .apply { description = context.getString(R.string.reminders_channel_description) }
    manager.createNotificationChannel(channel)
}

fun canPostNotifications(context: Context): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

/**
 * Plans the next SIP-day and zakat notifications from the unlocked account and hands them to WorkManager. The engine
 * works out the dates; what is stored on the phone is only an id, a date and a generic sentence, never an amount.
 * Called after every change while unlocked, so a finished SIP month moves its reminder to next month.
 */
object ReminderSync {
    suspend fun run(
        context: Context,
        engine: EngineClient,
        fundNightly: Boolean = false,
    ) {
        val work = WorkManager.getInstance(context)
        scheduleFundNight(context, fundNightly)
        try {
            val reply = ApiJson.decodeFromJsonElement(RemindersReply.serializer(), engine.call("reminders.view"))
            val now = LocalDateTime.now()
            val specs =
                reminderSpecs(
                    reply,
                    now.toLocalDate(),
                    now.toLocalTime().isBefore(LocalTime.of(NINE, 0)),
                    context.getString(R.string.reminder_sip_title),
                    context.getString(R.string.reminder_sip_body),
                )
            KNOWN_IDS.forEach { work.cancelUniqueWork("reminder-$it") }
            specs.forEach { schedule(work, it, now) }
        } catch (e: EngineException) {
            // Reminders are a convenience: a locked or failing engine just leaves the earlier ones in place.
            EngineFailures.report("reminders", e)
        } catch (e: IllegalArgumentException) {
            EngineFailures.report("reminders:decode", e)
        }
    }

    /** The nightly "update fund prices" nudge: generic text, 9 PM, repeated by the worker itself. Cancelled when the switch is off. */
    fun scheduleFundNight(
        context: Context,
        on: Boolean,
    ) {
        val work = WorkManager.getInstance(context)
        if (!on) {
            work.cancelUniqueWork("reminder-$FUNDS_ID")
            return
        }
        val now = LocalDateTime.now()
        var at = now.toLocalDate().atTime(NIGHT, 0)
        if (!at.isAfter(now)) at = at.plusDays(1)
        val request =
            OneTimeWorkRequestBuilder<ReminderWorker>()
                .setInitialDelay(Duration.between(now, at).toMillis(), TimeUnit.MILLISECONDS)
                .setInputData(
                    Data.Builder().putString(KEY_ID, FUNDS_ID)
                        .putString(KEY_TITLE, context.getString(R.string.reminder_funds_title))
                        .putString(KEY_BODY, context.getString(R.string.reminder_funds_body))
                        .putString(KEY_KIND, "funds").build(),
                )
                .build()
        work.enqueueUniqueWork("reminder-$FUNDS_ID", ExistingWorkPolicy.REPLACE, request)
    }

    private fun schedule(
        work: WorkManager,
        spec: ReminderSpec,
        now: LocalDateTime,
    ) {
        val at = spec.date.atTime(NINE, 0)
        val delay = Duration.between(now, at).toMillis().coerceAtLeast(0)
        val request =
            OneTimeWorkRequestBuilder<ReminderWorker>()
                .setInitialDelay(delay, TimeUnit.MILLISECONDS)
                .setInputData(Data.Builder().putString(KEY_ID, spec.id).putString(KEY_TITLE, spec.title).putString(KEY_BODY, spec.body).putString(KEY_KIND, spec.kind).build())
                .build()
        work.enqueueUniqueWork("reminder-${spec.id}", ExistingWorkPolicy.REPLACE, request)
    }
}

/** Shows one reminder when its time comes. The text was fixed when it was scheduled. */
class ReminderWorker(
    private val context: Context,
    params: WorkerParameters,
) : CoroutineWorker(context, params) {
    @SuppressLint("MissingPermission")
    override suspend fun doWork(): Result {
        if (!canPostNotifications(context)) return Result.success()
        ensureReminderChannel(context)
        val id = inputData.getString(KEY_ID).orEmpty()
        val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)?.putExtra("kind", inputData.getString(KEY_KIND))
        val tap = launch?.let { PendingIntent.getActivity(context, id.hashCode(), it, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT) }
        val notification =
            NotificationCompat.Builder(context, REMINDERS_CHANNEL)
                .setSmallIcon(R.drawable.ic_launcher_monochrome)
                .setContentTitle(inputData.getString(KEY_TITLE))
                .setContentText(inputData.getString(KEY_BODY))
                .setAutoCancel(true)
                .setContentIntent(tap)
                .build()
        context.getSystemService(NotificationManager::class.java).notify(id.hashCode(), notification)
        if (id == FUNDS_ID) ReminderSync.scheduleFundNight(context, true)
        return Result.success()
    }
}
