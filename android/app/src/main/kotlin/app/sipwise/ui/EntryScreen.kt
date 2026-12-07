package app.sipwise.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.InputChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.sipwise.R
import app.sipwise.designsystem.ListRow
import app.sipwise.designsystem.ScreenSkeleton
import app.sipwise.designsystem.Spacing
import app.sipwise.designsystem.TickerTile
import app.sipwise.model.EntryCompany
import app.sipwise.model.EntryForm
import app.sipwise.model.EntryKind
import app.sipwise.model.EntryPortfolio
import app.sipwise.model.money
import app.sipwise.model.searchDirectory
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@Composable
fun EntryScreen(
    viewModel: EntryViewModel,
    onDone: () -> Unit,
) {
    val ui by viewModel.ui.collectAsStateWithLifecycle()
    LaunchedEffect(ui.saved) { if (ui.saved) onDone() }
    val options = ui.options
    if (options == null) {
        if (ui.error != null) Text(ui.error.orEmpty(), modifier = Modifier.padding(Spacing.gutter)) else ScreenSkeleton()
        return
    }
    if (ui.missing) {
        Text(stringResource(R.string.entry_missing), modifier = Modifier.padding(Spacing.gutter))
        return
    }
    ui.readOnly?.let {
        Text(it, modifier = Modifier.padding(Spacing.gutter))
        return
    }
    val form = ui.form
    var leave by remember { mutableStateOf(false) }
    val dirty = !ui.saved && form != ui.baseline
    BackHandler(enabled = dirty) { leave = true }
    val portfolio = options.portfolios.firstOrNull { it.id == form.portfolioId }
    val heldCompany = portfolio?.companies?.firstOrNull { it.ticker == form.ticker }
    Column(Modifier.fillMaxSize().imePadding()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(Spacing.gutter),
            verticalArrangement = Arrangement.spacedBy(Spacing.md),
        ) {
            if (ui.editing) Text(stringResource(R.string.entry_edit_title), style = MaterialTheme.typography.titleLarge)
            KindChips(ui, viewModel)
            PortfolioChips(ui, options.portfolios.filter { !it.locked }, viewModel)
            CompanyPicker(ui, portfolio?.companies.orEmpty(), heldCompany, viewModel)
            if (form.newCompany) NewCompanyFields(form, options.sectors, viewModel::update)
            DateField(stringResource(R.string.entry_date), form.date) { viewModel.update(form.copy(date = it)) }
            if (!ui.editing) DayChips(viewModel)
            KindFields(ui, heldCompany, viewModel)
            OutlinedTextField(
                value = form.note,
                onValueChange = { viewModel.update(form.copy(note = it)) },
                label = { Text(stringResource(R.string.entry_note)) },
                modifier = Modifier.fillMaxWidth(),
            )
            ui.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            if (ui.editing) {
                OutlinedButton(onClick = { viewModel.askVoid(true) }, enabled = !ui.busy, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.entry_void))
                }
            }
        }
        SaveBar(ui.totals?.label, ui.totals?.let { money(it.total) }, ui.busy, onSave = viewModel::submit)
    }
    if (leave) {
        DiscardDialog(
            onKeep = { leave = false },
            onDiscard = {
                leave = false
                onDone()
            },
        )
    }
    if (ui.confirmVoid) VoidDialog(onCancel = { viewModel.askVoid(false) }, onConfirm = viewModel::confirmVoid)
}

@Composable
private fun KindChips(
    ui: EntryUi,
    viewModel: EntryViewModel,
) {
    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        items(EntryKind.entries) { kind ->
            FilterChip(
                selected = kind == ui.form.kind,
                enabled = !ui.editing,
                onClick = { viewModel.update(ui.form.copy(kind = kind)) },
                label = { Text(stringResource(kindLabel(kind))) },
            )
        }
    }
}

@Composable
private fun PortfolioChips(
    ui: EntryUi,
    writable: List<EntryPortfolio>,
    viewModel: EntryViewModel,
) {
    if (writable.size < 2 || ui.editing) return
    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        items(writable) { p ->
            FilterChip(
                selected = p.id == ui.form.portfolioId,
                onClick = { viewModel.update(ui.form.copy(portfolioId = p.id, ticker = "", newCompany = false)) },
                label = { Text(p.name) },
            )
        }
    }
}

@Composable
private fun DayChips(viewModel: EntryViewModel) {
    Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        AssistChip(onClick = { viewModel.setDaysAgo(0) }, label = { Text(stringResource(R.string.entry_today)) })
        AssistChip(onClick = { viewModel.setDaysAgo(1) }, label = { Text(stringResource(R.string.entry_yesterday)) })
    }
}

@Composable
private fun KindFields(
    ui: EntryUi,
    held: EntryCompany?,
    viewModel: EntryViewModel,
) {
    val form = ui.form
    when (form.kind) {
        EntryKind.DIVIDEND -> NumberField(R.string.entry_per_share, form.perShare) { viewModel.update(form.copy(perShare = it)) }
        EntryKind.SPLIT -> {
            NumberField(R.string.entry_old_shares, form.oldShares) { viewModel.update(form.copy(oldShares = it)) }
            NumberField(R.string.entry_new_shares, form.newShares) { viewModel.update(form.copy(newShares = it)) }
        }
        else -> TradeFields(ui, held, viewModel)
    }
}

@Composable
private fun DiscardDialog(
    onKeep: () -> Unit,
    onDiscard: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onKeep,
        title = { Text(stringResource(R.string.entry_discard_title)) },
        text = { Text(stringResource(R.string.entry_discard_body)) },
        confirmButton = { Button(onClick = onDiscard) { Text(stringResource(R.string.entry_discard)) } },
        dismissButton = { TextButton(onClick = onKeep) { Text(stringResource(R.string.entry_keep_editing)) } },
    )
}

@Composable
private fun VoidDialog(
    onCancel: () -> Unit,
    onConfirm: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onCancel,
        title = { Text(stringResource(R.string.entry_void_title)) },
        text = { Text(stringResource(R.string.entry_void_body)) },
        confirmButton = { Button(onClick = onConfirm) { Text(stringResource(R.string.entry_void_confirm)) } },
        dismissButton = { TextButton(onClick = onCancel) { Text(stringResource(R.string.entry_cancel)) } },
    )
}

/** Shares, price, fees, month and the total, with what you hold on a sale and an estimate of the broker fees. */
@Composable
private fun TradeFields(
    ui: EntryUi,
    held: EntryCompany?,
    viewModel: EntryViewModel,
) {
    val form = ui.form
    NumberField(R.string.entry_shares, form.shares) { viewModel.update(form.copy(shares = it)) }
    if (form.kind == EntryKind.SELL && held != null && !ui.editing) {
        val typed = form.shares.toDoubleOrNull()
        val over = typed != null && typed > held.held
        Text(
            stringResource(if (over) R.string.entry_sell_over else R.string.entry_you_hold, trimmedShares(held.held)),
            style = MaterialTheme.typography.bodySmall,
            color = if (over) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
    NumberField(R.string.entry_price, form.price) { viewModel.update(form.copy(price = it)) }
    NumberField(R.string.entry_fees, form.fees) { viewModel.update(form.copy(fees = it)) }
    val estimate = ui.totals?.estimatedFees
    if (estimate != null && form.fees.isBlank()) {
        AssistChip(
            onClick = viewModel::useEstimatedFees,
            label = { Text(stringResource(R.string.entry_use_estimate, money(estimate))) },
        )
    }
    if (form.kind == EntryKind.BUY) {
        MonthPickerField(stringResource(R.string.month_picker_label), form.month, !ui.busy) { viewModel.update(form.copy(month = it)) }
    }
}

private fun trimmedShares(value: Double): String = java.math.BigDecimal.valueOf(value).stripTrailingZeros().toPlainString()

/** The total and Save, pinned above the keyboard so Save is never out of reach. */
@Composable
internal fun SaveBar(
    totalLabel: String?,
    total: String?,
    busy: Boolean,
    onSave: () -> Unit,
) {
    Surface(tonalElevation = 3.dp, modifier = Modifier.fillMaxWidth()) {
        Row(
            Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.md),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(Spacing.md),
        ) {
            Column(Modifier.weight(1f)) {
                if (totalLabel != null && total != null) {
                    Text(totalLabel, style = MaterialTheme.typography.labelMedium, maxLines = 1)
                    Text(total, style = MaterialTheme.typography.titleLarge, maxLines = 1)
                }
            }
            Button(onClick = onSave, enabled = !busy) {
                Text(stringResource(if (busy) R.string.entry_saving else R.string.entry_save))
            }
        }
    }
}

/**
 * Search the portfolio's companies and the shared PSX directory as you type. A chosen company shows as a chip;
 * one that is not in the portfolio yet is added in the same save.
 */
@Composable
private fun CompanyPicker(
    ui: EntryUi,
    companies: List<EntryCompany>,
    held: EntryCompany?,
    viewModel: EntryViewModel,
) {
    val form = ui.form
    val chosen = held?.let { "${it.ticker} · ${it.name}" } ?: if (form.newCompany && form.symbol.isNotBlank()) "${form.symbol} · ${form.companyName}" else null
    if (chosen != null) {
        InputChip(
            selected = true,
            enabled = !ui.editing,
            onClick = viewModel::clearCompany,
            label = { Text(chosen) },
            trailingIcon = { if (!ui.editing) Icon(Icons.Outlined.Close, contentDescription = stringResource(R.string.entry_change_company)) },
        )
        return
    }
    OutlinedTextField(
        value = ui.query,
        onValueChange = viewModel::setQuery,
        label = { Text(stringResource(R.string.entry_search_company)) },
        leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )
    val q = ui.query.trim().lowercase()
    val mine = if (q.isEmpty()) companies.take(MAX_SHOWN) else companies.filter { it.ticker.lowercase().contains(q) || it.name.lowercase().contains(q) }.take(MAX_SHOWN)
    val heldTickers = companies.map { it.ticker }.toSet()
    val others = searchDirectory(ui.directory, ui.query).filter { it.ticker !in heldTickers }
    if (mine.isEmpty() && others.isEmpty()) {
        if (q.isNotEmpty()) Text(stringResource(R.string.entry_no_company), style = MaterialTheme.typography.bodySmall)
        TextButton(onClick = { viewModel.update(form.copy(newCompany = true, ticker = "", symbol = ui.query.trim().uppercase())) }) {
            Text(stringResource(R.string.entry_new_company_option))
        }
        return
    }
    Column {
        mine.forEach { c ->
            CompanyRow(c.ticker, c.name, if (c.held > 0) stringResource(R.string.entry_you_hold, trimmedShares(c.held)) else c.sector) { viewModel.pickHeld(c) }
        }
        others.forEach { c -> CompanyRow(c.ticker, c.name, c.sector) { viewModel.pickNew(c) } }
    }
}

@Composable
private fun CompanyRow(
    ticker: String,
    name: String,
    detail: String,
    onClick: () -> Unit,
) {
    ListRow(
        title = "$ticker · $name",
        subtitle = detail,
        onClick = onClick,
        leading = { TickerTile(ticker) },
    )
}

private const val MAX_SHOWN = 6

@Composable
private fun NewCompanyFields(
    form: EntryForm,
    sectors: List<String>,
    onChange: (EntryForm) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
        OutlinedTextField(
            value = form.symbol,
            onValueChange = { onChange(form.copy(symbol = it.uppercase())) },
            label = { Text(stringResource(R.string.entry_symbol)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = form.companyName,
            onValueChange = { onChange(form.copy(companyName = it)) },
            label = { Text(stringResource(R.string.entry_company_name)) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            items(sectors) { sector ->
                FilterChip(selected = sector == form.sector, onClick = { onChange(form.copy(sector = sector)) }, label = { Text(sector) })
            }
        }
        Text(stringResource(R.string.entry_new_company_hint), style = MaterialTheme.typography.bodySmall)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun DateField(
    label: String,
    value: String,
    onChange: (String) -> Unit,
) {
    var open by remember { mutableStateOf(false) }
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(label) },
        singleLine = true,
        trailingIcon = { TextButton(onClick = { open = true }) { Text(stringResource(R.string.entry_pick_date)) } },
        modifier = Modifier.fillMaxWidth(),
    )
    if (open) {
        val initial = runCatching { LocalDate.parse(value).atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli() }.getOrNull()
        val state = rememberDatePickerState(initialSelectedDateMillis = initial)
        DatePickerDialog(
            onDismissRequest = { open = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        state.selectedDateMillis?.let { onChange(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString()) }
                        open = false
                    },
                ) { Text(stringResource(R.string.entry_date_ok)) }
            },
            dismissButton = { TextButton(onClick = { open = false }) { Text(stringResource(R.string.entry_cancel)) } },
        ) { DatePicker(state = state) }
    }
}

@Composable
internal fun NumberField(
    label: Int,
    value: String,
    onChange: (String) -> Unit,
) {
    OutlinedTextField(
        value = value,
        onValueChange = onChange,
        label = { Text(stringResource(label)) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        modifier = Modifier.fillMaxWidth(),
    )
}

private fun kindLabel(kind: EntryKind) =
    when (kind) {
        EntryKind.BUY -> R.string.entry_kind_buy
        EntryKind.SELL -> R.string.entry_kind_sell
        EntryKind.OPENING -> R.string.entry_kind_opening
        EntryKind.DIVIDEND -> R.string.entry_kind_dividend
        EntryKind.SPLIT -> R.string.entry_kind_split
    }
