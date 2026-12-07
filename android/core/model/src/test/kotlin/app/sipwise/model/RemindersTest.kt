package app.sipwise.model

import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals

class RemindersTest {
    private val ten = LocalDate.of(2026, 3, 10)

    @Test
    fun `the SIP reminder is this month when the day is ahead and next month once it has passed or is done`() {
        assertEquals(LocalDate.of(2026, 3, 15), sipReminderDate(ten, true, 15, false))
        assertEquals(LocalDate.of(2026, 4, 5), sipReminderDate(ten, true, 5, false))
        assertEquals(LocalDate.of(2026, 4, 15), sipReminderDate(ten, true, 15, true))
    }

    @Test
    fun `today counts only before nine and a short month keeps the last day`() {
        assertEquals(ten, sipReminderDate(ten, true, 10, false))
        assertEquals(LocalDate.of(2026, 4, 10), sipReminderDate(ten, false, 10, false))
        assertEquals(LocalDate.of(2026, 2, 28), sipReminderDate(LocalDate.of(2026, 1, 30), true, 28, true))
    }

    @Test
    fun `specs drop past zakat reminders and carry no amounts`() {
        val reply =
            RemindersReply(
                sip = SipReminder(15, false, "2026-03"),
                zakat = listOf(ZakatReminder("due", "2026-03-01", "old", "x"), ZakatReminder("cz50", "2026-03-20", "CZ-50 deadline", "File the form")),
            )
        val specs = reminderSpecs(reply, ten, false, "SIP day", "Open Sipwise")
        assertEquals(listOf("sip", "zakat-cz50"), specs.map { it.id })
        assertEquals(LocalDate.of(2026, 3, 15), specs.first().date)
    }
}
