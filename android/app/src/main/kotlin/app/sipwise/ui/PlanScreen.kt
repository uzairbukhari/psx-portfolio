package app.sipwise.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.sipwise.R
import app.sipwise.designsystem.BrandColors
import app.sipwise.designsystem.ErrorState
import app.sipwise.designsystem.ListRow
import app.sipwise.designsystem.MoneyText
import app.sipwise.designsystem.NightSlab
import app.sipwise.designsystem.Overline
import app.sipwise.designsystem.ProgressRing
import app.sipwise.designsystem.ScreenSkeleton
import app.sipwise.designsystem.SipwiseCard
import app.sipwise.designsystem.SipwiseNumbers
import app.sipwise.designsystem.SipwiseTheme
import app.sipwise.designsystem.SlabColors
import app.sipwise.designsystem.Spacing
import app.sipwise.designsystem.TargetBar
import app.sipwise.designsystem.TickerTile
import app.sipwise.model.MonthBuy
import app.sipwise.model.PlanRow
import app.sipwise.model.PlanView
import app.sipwise.model.ReviewRow
import app.sipwise.model.money
import app.sipwise.model.moneyShort
import app.sipwise.model.monthTitle
import app.sipwise.model.shiftMonth
import app.sipwise.model.shortDate

@Composable
fun PlanScreen(
    viewModel: PlanViewModel,
    onEditTargets: () -> Unit,
    onOpenPicks: (String) -> Unit,
) {
    val ui by viewModel.ui.collectAsStateWithLifecycle()
    val view = ui.view
    if (view == null) {
        if (ui.error != null) ErrorState(ui.error.orEmpty(), stringResource(R.string.error_retry), onRetry = viewModel::retry) else ScreenSkeleton()
        return
    }
    LazyColumn(
        contentPadding = PaddingValues(horizontal = Spacing.gutter, vertical = Spacing.sm),
        verticalArrangement = Arrangement.spacedBy(Spacing.md),
    ) {
        item { BudgetCard(view, onShift = viewModel::shift, onEdit = { viewModel.editBudget(true) }) }
        item { OutlinedButton(onClick = { onOpenPicks(view.month) }, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.picks_open)) } }
        if (view.bought.isNotEmpty()) {
            item { Text(pluralStringResource(R.plurals.plan_bought_title, view.bought.size, monthTitle(view.month, false), view.bought.size), style = MaterialTheme.typography.titleMedium) }
            items(view.bought, key = { it.id }) { BoughtItem(it) }
        }
        if (view.targetedCount == 0) {
            item { NoTargets(view, onEditTargets) }
        } else {
            item { PlanBody(view, ui, viewModel, onEditTargets) }
            item { PlanSettings(ui, viewModel) }
        }
    }
    if (ui.editingBudget) {
        BudgetDialog(view, ui.busy, ui.error, onSave = viewModel::saveBudget, onDismiss = { viewModel.editBudget(false) })
    }
    ui.review?.let { ReviewDialog(view, ui, it, viewModel) }
}

@Composable
private fun BudgetCard(
    view: PlanView,
    onShift: (Int) -> Unit,
    onEdit: () -> Unit,
) {
    NightSlab(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton(onClick = { onShift(-1) }) { Text(stringResource(R.string.plan_prev, monthTitle(shiftMonth(view.month, -1))), color = BrandColors.sky) }
            TextButton(onClick = { onShift(1) }) { Text(stringResource(R.string.plan_next, monthTitle(shiftMonth(view.month, 1))), color = BrandColors.sky) }
        }
        val plan = view.plan
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.lg)) {
            if (plan != null && view.budgetSet && plan.budget > 0) {
                ProgressRing((plan.already / plan.budget).toFloat().coerceIn(0f, 1f), centerText = "${(plan.already / plan.budget * PERCENT).toInt()}%")
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                Overline(monthTitle(view.month), color = SlabColors.muted)
                MoneyText(
                    if (view.budgetSet) moneyShort(plan?.budget ?: view.budget) else stringResource(R.string.plan_budget_not_set),
                    style = SipwiseNumbers.large,
                    color = SlabColors.ink,
                )
                Text(
                    stringResource(
                        when {
                            view.month == view.now -> R.string.plan_this_month
                            view.month > view.now -> R.string.plan_upcoming
                            else -> R.string.plan_past
                        },
                    ),
                    style = MaterialTheme.typography.bodySmall,
                    color = SlabColors.muted,
                )
            }
        }
        HorizontalDivider(color = SlabColors.track)
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xl)) {
            Column {
                Text(stringResource(R.string.plan_bought), style = MaterialTheme.typography.labelMedium, color = SlabColors.muted)
                MoneyText(moneyShort(plan?.already ?: 0.0), style = SipwiseNumbers.medium, color = SlabColors.ink)
            }
            if (view.budgetSet) {
                Column {
                    Text(stringResource(R.string.plan_left), style = MaterialTheme.typography.labelMedium, color = SlabColors.muted)
                    MoneyText(moneyShort(plan?.remaining ?: 0.0), style = SipwiseNumbers.medium, color = SlabColors.ink)
                }
            }
        }
        val monthName = monthTitle(view.month, false)
        val label = if (view.budgetSet) stringResource(R.string.plan_edit_budget, monthName) else stringResource(R.string.plan_set_budget, monthName)
        if (view.budgetSet) {
            GhostButton(label, onClick = onEdit, enabled = !view.readOnly)
        } else {
            BrandButton(label, onClick = onEdit, enabled = !view.readOnly)
        }
    }
}

private const val PERCENT = 100

@Composable
private fun BoughtItem(buy: MonthBuy) {
    SipwiseCard(Modifier.fillMaxWidth()) {
        ListRow(
            title = buy.ticker,
            subtitle = "${pluralStringResource(R.plurals.plan_shares, buy.shares.toInt(), buy.shares.toInt())}${buy.price?.let { " @ ${money(it)}" }.orEmpty()} · ${shortDate(buy.date)}",
            modifier = Modifier.padding(horizontal = Spacing.lg),
            leading = { TickerTile(buy.ticker) },
            trailing = { MoneyText(money(buy.amount), style = SipwiseNumbers.small) },
        )
    }
}

@Composable
private fun NoTargets(
    view: PlanView,
    onEditTargets: () -> Unit,
) {
    SipwiseCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            Text(stringResource(R.string.plan_no_targets_title), style = MaterialTheme.typography.titleMedium)
            Text(stringResource(R.string.plan_no_targets_body), style = MaterialTheme.typography.bodyMedium)
            if (view.companyCount == 0) Text(stringResource(R.string.plan_no_companies), style = MaterialTheme.typography.bodyMedium)
            BrandButton(stringResource(R.string.plan_set_targets), onClick = onEditTargets, enabled = !view.readOnly && view.companyCount > 0)
        }
    }
}

@Composable
private fun PlanBody(
    view: PlanView,
    ui: PlanUi,
    viewModel: PlanViewModel,
    onEditTargets: () -> Unit,
) {
    val plan = view.plan
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
        PlanNotices(view)
        OutlinedButton(onClick = onEditTargets, enabled = !view.readOnly, modifier = Modifier.fillMaxWidth()) {
            Text(stringResource(R.string.plan_edit_targets))
        }
        if (plan != null && view.budgetSet && plan.errors.isEmpty()) {
            Text(stringResource(R.string.plan_suggested), style = MaterialTheme.typography.titleMedium)
            Text(stringResource(R.string.plan_suggested_note, money(plan.invested), money(plan.leftover)), style = MaterialTheme.typography.bodySmall)
            plan.rows.forEach { SuggestionItem(it) }
            if (view.buys.isNotEmpty() && !view.readOnly) {
                ReceiverChooser(view, ui, viewModel)
                BrandButton(pluralStringResource(R.plurals.plan_record_all, view.buys.size, view.buys.size), onClick = viewModel::openReview)
            }
        }
    }
}

@Composable
private fun PlanNotices(view: PlanView) {
    view.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
    if (view.targetState.status != "exact") {
        Text(stringResource(R.string.plan_targets_total, view.targetState.total.toInt()), style = MaterialTheme.typography.bodyMedium)
    }
    view.priceErrors.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
    if (view.plan == null) return
    if (!view.budgetSet) {
        Text(stringResource(R.string.plan_set_budget_prompt, monthTitle(view.month)), style = MaterialTheme.typography.bodyMedium)
    } else {
        view.otherErrors.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
    }
    if (view.complete) Text(stringResource(R.string.plan_complete), style = MaterialTheme.typography.titleSmall)
}

@Composable
private fun ReceiverChooser(
    view: PlanView,
    ui: PlanUi,
    viewModel: PlanViewModel,
) {
    if (view.receivers.size < 2) return
    Text(stringResource(R.string.plan_record_in), style = MaterialTheme.typography.labelLarge)
    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        items(view.receivers, key = { it.id }) {
            FilterChip(
                selected = (ui.receiverId ?: view.homeId) == it.id,
                onClick = { viewModel.setReceiver(it.id) },
                label = { Text(it.name) },
            )
        }
    }
    Text(stringResource(R.string.plan_record_in_note), style = MaterialTheme.typography.bodySmall)
}

@Composable
private fun SuggestionItem(row: PlanRow) {
    SipwiseCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.md)) {
                TickerTile(row.ticker)
                Column(Modifier.weight(1f)) {
                    Text(row.ticker, style = MaterialTheme.typography.titleSmall)
                    Text(row.name, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(if (row.shares > 0) pluralStringResource(R.plurals.plan_shares, row.shares.toInt(), row.shares.toInt()) else "—", style = MaterialTheme.typography.titleSmall)
                    if (row.amount > 0) MoneyText(money(row.amount), style = SipwiseNumbers.tiny, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            if (row.amount <= 0 && row.reason.isNotEmpty()) {
                Text(row.reason, style = MaterialTheme.typography.bodySmall, color = SipwiseTheme.colors.warn)
            }
            Text(
                stringResource(
                    R.string.plan_row_weights,
                    "%.1f".format(row.currentWeight),
                    "%.0f".format(row.target),
                    row.price?.let { money(it) } ?: stringResource(R.string.plan_price_missing),
                ),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            TargetBar(row.currentWeight, row.target)
        }
    }
}

@Composable
private fun PlanSettings(
    ui: PlanUi,
    viewModel: PlanViewModel,
) {
    SipwiseCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            Text(stringResource(R.string.plan_settings), style = MaterialTheme.typography.titleMedium)
            OutlinedTextField(
                value = ui.fee,
                onValueChange = viewModel::setFee,
                label = { Text(stringResource(R.string.plan_fee)) },
                supportingText = { Text(stringResource(R.string.plan_fee_hint)) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.fillMaxWidth(),
            )
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.md)) {
                Column(Modifier.weight(1f)) {
                    Text(stringResource(R.string.plan_old_quotes))
                    Text(stringResource(R.string.plan_old_quotes_hint), style = MaterialTheme.typography.bodySmall)
                }
                Switch(checked = ui.allowOld, onCheckedChange = viewModel::setAllowOld)
            }
        }
    }
}

@Composable
private fun BudgetDialog(
    view: PlanView,
    busy: Boolean,
    error: String?,
    onSave: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    var amount by remember(view.month) { mutableStateOf(view.budget?.toLong()?.toString().orEmpty()) }
    val title = monthTitle(view.month)
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.plan_budget_title, title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                OutlinedTextField(
                    value = amount,
                    onValueChange = { amount = it },
                    label = { Text(stringResource(R.string.plan_budget_label, title)) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                )
                Text(stringResource(R.string.plan_budget_note, title), style = MaterialTheme.typography.bodySmall)
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(onClick = { onSave(amount) }, enabled = !busy) { Text(stringResource(if (busy) R.string.entry_saving else R.string.entry_save)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.entry_cancel)) } },
    )
}

@Composable
private fun ReviewDialog(
    view: PlanView,
    ui: PlanUi,
    review: ReviewState,
    viewModel: PlanViewModel,
) {
    val count = review.rows.count { it.ticker !in review.excluded }
    AlertDialog(
        onDismissRequest = viewModel::closeReview,
        title = { Text(stringResource(R.string.plan_review_title)) },
        text = {
            LazyColumn(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                item { Text(stringResource(R.string.plan_review_note), style = MaterialTheme.typography.bodySmall) }
                items(review.rows, key = { it.ticker }) { row -> ReviewItem(row, row.ticker in review.excluded, review.result.errors[row.ticker], viewModel) }
                item {
                    Text(stringResource(R.string.plan_review_total, money(review.result.total)), style = MaterialTheme.typography.titleMedium)
                    Text(
                        stringResource(R.string.plan_review_breakdown, money(review.result.gross), money(review.result.fees), ui.fee, view.month),
                        style = MaterialTheme.typography.bodySmall,
                    )
                    ui.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
            }
        },
        confirmButton = {
            Button(onClick = viewModel::record, enabled = !ui.busy && count > 0) {
                Text(pluralStringResource(R.plurals.plan_record_buys, count, count))
            }
        },
        dismissButton = { TextButton(onClick = viewModel::closeReview) { Text(stringResource(R.string.entry_cancel)) } },
    )
}

@Composable
private fun ReviewItem(
    row: ReviewRow,
    off: Boolean,
    problem: String?,
    viewModel: PlanViewModel,
) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text(row.ticker, style = MaterialTheme.typography.titleSmall)
            FilterChip(
                selected = !off,
                onClick = { viewModel.toggleRow(row.ticker) },
                label = { Text(stringResource(if (off) R.string.plan_review_left_out else R.string.plan_review_included)) },
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            OutlinedTextField(
                value = row.shares,
                onValueChange = { viewModel.editRow(row.ticker, shares = it) },
                label = { Text(stringResource(R.string.entry_shares)) },
                enabled = !off,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.weight(1f),
            )
            OutlinedTextField(
                value = row.price,
                onValueChange = { viewModel.editRow(row.ticker, price = it) },
                label = { Text(stringResource(R.string.entry_price)) },
                enabled = !off,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.weight(1f),
            )
        }
        if (!off && problem != null) Text(problem, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
    }
}
