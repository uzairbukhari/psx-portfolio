package app.sipwise.model

import kotlinx.serialization.Serializable
import java.time.LocalDate
import java.time.YearMonth

@Serializable
data class SipReminder(val day: Int, val complete: Boolean, val month: String)

@Serializable
data class ZakatReminder(val id: String, val date: String, val title: String, val body: String)

/** Reply of `reminders.view`: what the phone should remind about. No amounts, ever. */
@Serializable
data class RemindersReply(
    val asOf: String = "",
    val sip: SipReminder? = null,
    val zakat: List<ZakatReminder> = emptyList(),
)

/** One local notification to schedule at 9 in the morning of [date]. */
data class ReminderSpec(val id: String, val date: LocalDate, val title: String, val body: String, val kind: String)

/**
 * The day the next SIP reminder falls on: this month's SIP day when it is still ahead (or today before 9), otherwise
 * next month's. A month that is already done always points at next month.
 */
fun sipReminderDate(
    today: LocalDate,
    beforeNine: Boolean,
    day: Int,
    complete: Boolean,
): LocalDate {
    fun inMonth(month: YearMonth) = month.atDay(day.coerceIn(1, month.lengthOfMonth()))
    val thisMonth = inMonth(YearMonth.from(today))
    val stillAhead = thisMonth.isAfter(today) || (thisMonth == today && beforeNine)
    return if (!complete && stillAhead) thisMonth else inMonth(YearMonth.from(today).plusMonths(1))
}

/** Reminders to schedule from the engine's reply, dropping any that is already past. */
fun reminderSpecs(
    reply: RemindersReply,
    today: LocalDate,
    beforeNine: Boolean,
    sipTitle: String,
    sipBody: String,
): List<ReminderSpec> {
    val specs = mutableListOf<ReminderSpec>()
    reply.sip?.let { sip -> specs.add(ReminderSpec("sip", sipReminderDate(today, beforeNine, sip.day, sip.complete), sipTitle, sipBody, "sip-reminder")) }
    for (z in reply.zakat) {
        val date = runCatching { LocalDate.parse(z.date) }.getOrNull() ?: continue
        if (date.isAfter(today) || (date == today && beforeNine)) specs.add(ReminderSpec("zakat-${z.id}", date, z.title, z.body, "zakat-reminder"))
    }
    return specs
}
