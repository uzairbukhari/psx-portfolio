package app.sipwise.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import app.sipwise.R
import app.sipwise.designsystem.HabitSquare
import app.sipwise.designsystem.HabitState
import app.sipwise.designsystem.HabitStrip
import app.sipwise.designsystem.MixBar
import app.sipwise.designsystem.MixSegment
import app.sipwise.designsystem.Spacing
import app.sipwise.model.GuidedMonth
import app.sipwise.model.GuidedView
import app.sipwise.model.moneyShort
import kotlin.math.roundToInt

/** The beginner view of Insights: habit, three buckets, one thing to fix, and the rupee hedge. In plain words. */
@Composable
fun GuidedCards(guided: GuidedView) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
        if (guided.streak.monthsActive > 0) HabitCard(guided)
        if (guided.total > 0) BucketsCard(guided)
        ConcentrationCard(guided)
        if (guided.total > 0) HedgeCard(guided)
    }
}

@Composable
private fun HabitCard(guided: GuidedView) {
    InsightCard(R.string.guided_habit_title) {
        val streak = guided.streak
        Text(
            pluralStringResource(R.plurals.guided_streak, streak.current, streak.current),
            style = MaterialTheme.typography.titleMedium,
        )
        HabitStrip(guided.strip.map { HabitSquare(it.label, habitState(it), it.month) })
        Text(
            if (streak.thisMonthDone) stringResource(R.string.guided_month_done) else stringResource(R.string.guided_month_open),
            style = MaterialTheme.typography.bodySmall,
        )
        guided.completion.average?.let {
            Text(stringResource(R.string.guided_budget_average, (it * PERCENT).roundToInt()), style = MaterialTheme.typography.bodySmall)
        }
        guided.step.next?.let { next ->
            LinearProgressIndicator(progress = { guided.step.progress.toFloat() }, modifier = Modifier)
            Text(stringResource(R.string.guided_next_step, moneyShort(next)), style = MaterialTheme.typography.bodySmall)
        }
    }
}

private fun habitState(month: GuidedMonth): HabitState =
    when {
        month.done -> HabitState.MET
        month.current -> HabitState.CURRENT
        else -> HabitState.MISSED
    }

@Composable
private fun BucketsCard(guided: GuidedView) {
    InsightCard(R.string.guided_buckets_title) {
        val colors = listOf(MaterialTheme.colorScheme.primary, MaterialTheme.colorScheme.tertiary, MaterialTheme.colorScheme.secondary)
        MixBar(guided.buckets.mapIndexed { i, b -> MixSegment(b.label, b.share, colors[i % colors.size]) })
        guided.buckets.forEach { b ->
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                Text("${b.label} · ${b.share.roundToInt()}% · ${moneyShort(b.value)}", style = MaterialTheme.typography.titleSmall)
                Text(b.role, style = MaterialTheme.typography.bodySmall)
                if (b.assumed) Text(stringResource(R.string.guided_assumed), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun ConcentrationCard(guided: GuidedView) {
    val over = guided.concentration.over
    if (over.isEmpty()) return
    InsightCard(R.string.guided_concentration_title) {
        over.forEach {
            Text(stringResource(R.string.guided_over, it.ticker.ifEmpty { it.name }, it.share.roundToInt(), it.drop.roundToInt()), style = MaterialTheme.typography.bodyMedium)
        }
        val under = guided.concentration.under.map { it.ticker.ifEmpty { it.name } }
        if (under.isNotEmpty()) Text(stringResource(R.string.guided_under, under.joinToString(", ")), style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun HedgeCard(guided: GuidedView) {
    InsightCard(R.string.guided_hedge_title) {
        val hedge = guided.hedge
        val note =
            when (hedge.status) {
                "below" -> R.string.guided_hedge_below
                "above" -> R.string.guided_hedge_above
                else -> R.string.guided_hedge_in
            }
        Text(stringResource(note, hedge.share.roundToInt(), hedge.min, hedge.max), style = MaterialTheme.typography.bodyMedium)
    }
}

private const val PERCENT = 100
