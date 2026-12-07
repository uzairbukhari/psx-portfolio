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
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.sipwise.R
import app.sipwise.designsystem.ListRow
import app.sipwise.designsystem.ScreenSkeleton
import app.sipwise.designsystem.Spacing
import app.sipwise.model.AssetAccount
import app.sipwise.model.AssetForm
import app.sipwise.model.AssetKind
import app.sipwise.model.entryTypes
import app.sipwise.model.searchFunds

/** One entry for a cash, currency, gold, fund or savings-plan account: pick or create the account, then the figures. */
@Composable
fun AssetEntryScreen(
    viewModel: AssetEntryViewModel,
    onDone: () -> Unit,
) {
    val ui by viewModel.ui.collectAsStateWithLifecycle()
    val kind = ui.form.kind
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
    val accounts = portfolio?.accounts.orEmpty().filter { it.kind == kind.wire }
    Column(Modifier.fillMaxSize().imePadding()) {
        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(Spacing.gutter),
            verticalArrangement = Arrangement.spacedBy(Spacing.md),
        ) {
            val writable = options.portfolios.filter { !it.locked }
            if (writable.size > 1 && !ui.editing) {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                    items(writable) { p ->
                        FilterChip(
                            selected = p.id == form.portfolioId,
                            onClick = { viewModel.update(form.copy(portfolioId = p.id, assetId = "")) },
                            label = { Text(p.name) },
                        )
                    }
                }
            }
            if (!ui.editing) AccountPicker(kind, accounts, form, viewModel)
            if (form.assetId.isEmpty() && !ui.editing) NewAccountFields(kind, ui, options.subFunds.map { it.id to it.name }, viewModel)
            LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                items(entryTypes(kind)) { type ->
                    FilterChip(
                        selected = type == form.entryType,
                        onClick = { viewModel.update(form.copy(entryType = type)) },
                        label = { Text(stringResource(typeLabel(kind, type))) },
                    )
                }
            }
            DateField(stringResource(R.string.entry_date), form.date) { viewModel.update(form.copy(date = it)) }
            if (!ui.editing) {
                Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                    AssistChip(onClick = { viewModel.setDaysAgo(0) }, label = { Text(stringResource(R.string.entry_today)) })
                    AssistChip(onClick = { viewModel.setDaysAgo(1) }, label = { Text(stringResource(R.string.entry_yesterday)) })
                }
            }
            Figures(kind, form, viewModel)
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
        SaveBar(null, null, ui.busy, onSave = viewModel::submit)
    }
    if (leave) {
        AlertDialog(
            onDismissRequest = { leave = false },
            title = { Text(stringResource(R.string.entry_discard_title)) },
            text = { Text(stringResource(R.string.entry_discard_body)) },
            confirmButton = {
                Button(
                    onClick = {
                        leave = false
                        onDone()
                    },
                ) { Text(stringResource(R.string.entry_discard)) }
            },
            dismissButton = { TextButton(onClick = { leave = false }) { Text(stringResource(R.string.entry_keep_editing)) } },
        )
    }
    if (ui.confirmVoid) {
        AlertDialog(
            onDismissRequest = { viewModel.askVoid(false) },
            title = { Text(stringResource(R.string.entry_void_title)) },
            text = { Text(stringResource(R.string.entry_void_body)) },
            confirmButton = { Button(onClick = viewModel::confirmVoid) { Text(stringResource(R.string.entry_void_confirm)) } },
            dismissButton = { TextButton(onClick = { viewModel.askVoid(false) }) { Text(stringResource(R.string.entry_cancel)) } },
        )
    }
}

@Composable
private fun AccountPicker(
    kind: AssetKind,
    accounts: List<AssetAccount>,
    form: AssetForm,
    viewModel: AssetEntryViewModel,
) {
    if (kind == AssetKind.FUND) return
    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        items(accounts) { a ->
            FilterChip(selected = a.id == form.assetId, onClick = { viewModel.update(form.copy(assetId = a.id)) }, label = { Text(a.name) })
        }
        item {
            FilterChip(
                selected = form.assetId.isEmpty(),
                onClick = { viewModel.update(form.copy(assetId = "")) },
                label = { Text(stringResource(R.string.asset_new_account)) },
            )
        }
    }
}

@Composable
private fun NewAccountFields(
    kind: AssetKind,
    ui: AssetEntryUi,
    subFunds: List<Pair<String, String>>,
    viewModel: AssetEntryViewModel,
) {
    val form = ui.form
    when (kind) {
        AssetKind.CASH -> {
            NameField(R.string.asset_account_name, form) { viewModel.update(form.copy(name = it)) }
            Choices(listOf("bank", "wallet", "home"), form.heldAt, { stringResource(heldAtLabel(it)) }) { viewModel.update(form.copy(heldAt = it)) }
        }
        AssetKind.CURRENCY -> Choices(listOf("USD", "AED", "SAR"), form.currency, { it }) { viewModel.update(form.copy(currency = it)) }
        AssetKind.METAL -> {
            Choices(listOf("gold", "silver"), form.metal, { stringResource(if (it == "gold") R.string.asset_gold else R.string.asset_silver) }) { viewModel.update(form.copy(metal = it)) }
            if (form.metal == "gold") Choices(listOf("24", "22", "21", "18"), form.karat, { "${it}K" }) { viewModel.update(form.copy(karat = it)) }
        }
        AssetKind.FUND -> FundSearch(ui, viewModel)
        AssetKind.PLAN -> {
            NameField(R.string.asset_plan_name, form) { viewModel.update(form.copy(name = it)) }
            Choices(listOf("other", "pak-qatar-mbp"), form.provider, { stringResource(if (it == "other") R.string.asset_provider_other else R.string.asset_provider_pak_qatar) }) { viewModel.update(form.copy(provider = it)) }
            if (form.provider == "pak-qatar-mbp") {
                Choices(subFunds.map { it.first }, form.subFund, { id -> subFunds.firstOrNull { it.first == id }?.second ?: id }) { viewModel.update(form.copy(subFund = it)) }
            }
        }
    }
}

@Composable
private fun NameField(
    label: Int,
    form: AssetForm,
    onChange: (String) -> Unit,
) {
    OutlinedTextField(
        value = form.name,
        onValueChange = onChange,
        label = { Text(stringResource(label)) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
private fun Choices(
    values: List<String>,
    selected: String,
    label: @Composable (String) -> String,
    onPick: (String) -> Unit,
) {
    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        items(values) { v -> FilterChip(selected = v == selected, onClick = { onPick(v) }, label = { Text(label(v)) }) }
    }
}

@Composable
private fun FundSearch(
    ui: AssetEntryUi,
    viewModel: AssetEntryViewModel,
) {
    val chosen = ui.form.fund
    if (chosen != null) {
        ListRow(title = chosen.fundName, subtitle = chosen.amc, onClick = { viewModel.update(ui.form.copy(fund = null, assetId = "")) })
        return
    }
    OutlinedTextField(
        value = ui.query,
        onValueChange = viewModel::setQuery,
        label = { Text(stringResource(R.string.asset_search_fund)) },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )
    Column {
        searchFunds(ui.funds, ui.query).forEach { f -> ListRow(title = f.fundName, subtitle = f.amc, onClick = { viewModel.pickFund(f) }) }
    }
}

@Composable
private fun Figures(
    kind: AssetKind,
    form: AssetForm,
    viewModel: AssetEntryViewModel,
) {
    val unknownCostOk = form.entryType == "opening"
    when (kind) {
        AssetKind.CASH -> NumberField(R.string.asset_amount, form.amount) { viewModel.update(form.copy(amount = it)) }
        AssetKind.CURRENCY -> {
            NumberField(R.string.asset_units, form.units) { viewModel.update(form.copy(units = it)) }
            NumberField(if (unknownCostOk) R.string.asset_pkr_optional else R.string.asset_pkr, form.pkr) { viewModel.update(form.copy(pkr = it)) }
        }
        AssetKind.METAL -> {
            NumberField(R.string.asset_grams, form.grams) { viewModel.update(form.copy(grams = it)) }
            NumberField(if (unknownCostOk) R.string.asset_pkr_optional else R.string.asset_pkr, form.amount) { viewModel.update(form.copy(amount = it)) }
        }
        AssetKind.FUND -> {
            if (form.entryType != "dividend") NumberField(R.string.asset_fund_units, form.units) { viewModel.update(form.copy(units = it)) }
            NumberField(if (unknownCostOk) R.string.asset_pkr_optional else R.string.asset_pkr, form.amount) { viewModel.update(form.copy(amount = it)) }
        }
        AssetKind.PLAN ->
            NumberField(if (form.entryType == "valuation") R.string.asset_statement_value else R.string.asset_amount, form.amount) { viewModel.update(form.copy(amount = it)) }
    }
}

private fun heldAtLabel(value: String) =
    when (value) {
        "wallet" -> R.string.assets_cash_wallet
        "home" -> R.string.assets_cash_home
        else -> R.string.assets_cash_bank
    }

private fun typeLabel(
    kind: AssetKind,
    type: String,
): Int =
    when (type) {
        "deposit" -> R.string.asset_type_deposit
        "withdraw" -> R.string.asset_type_withdraw
        "opening" -> R.string.entry_kind_opening
        "buy" -> R.string.entry_kind_buy
        "sell" -> R.string.entry_kind_sell
        "redeem" -> R.string.asset_type_redeem
        "dividend" -> R.string.entry_kind_dividend
        "contribution" -> R.string.asset_type_payment
        "valuation" -> R.string.asset_type_statement
        else -> if (kind == AssetKind.CASH) R.string.asset_type_deposit else R.string.entry_kind_buy
    }
