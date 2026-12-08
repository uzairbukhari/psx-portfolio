package app.sipwise.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalance
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.CurrencyExchange
import androidx.compose.material.icons.outlined.FileUpload
import androidx.compose.material.icons.outlined.Paid
import androidx.compose.material.icons.outlined.Savings
import androidx.compose.material.icons.outlined.Toll
import androidx.compose.material.icons.outlined.TrendingUp
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import app.sipwise.AddEntry
import app.sipwise.AssetEntryRoute
import app.sipwise.ImportRoute
import app.sipwise.R
import app.sipwise.designsystem.SipwiseCard
import app.sipwise.designsystem.Spacing

private class AddOption(val title: Int, val hint: Int, val icon: ImageVector, val target: Any)

private val options =
    listOf(
        AddOption(R.string.add_stock_trade, R.string.add_stock_trade_hint, Icons.Outlined.TrendingUp, AddEntry()),
        AddOption(R.string.add_dividend, R.string.add_dividend_hint, Icons.Outlined.Paid, AddEntry(kind = "dividend")),
        AddOption(R.string.add_fund, R.string.add_fund_hint, Icons.Outlined.AccountBalance, AssetEntryRoute("fund")),
        AddOption(R.string.add_metal, R.string.add_metal_hint, Icons.Outlined.Toll, AssetEntryRoute("metal")),
        AddOption(R.string.add_currency, R.string.add_currency_hint, Icons.Outlined.CurrencyExchange, AssetEntryRoute("currency")),
        AddOption(R.string.add_cash, R.string.add_cash_hint, Icons.Outlined.AccountBalanceWallet, AssetEntryRoute("cash")),
        AddOption(R.string.add_plan, R.string.add_plan_hint, Icons.Outlined.Savings, AssetEntryRoute("plan")),
        AddOption(R.string.add_import, R.string.add_import_hint, Icons.Outlined.FileUpload, ImportRoute),
    )

/** What are you adding? One tap per asset class, plus the statement import. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AddSheet(
    onDismiss: () -> Unit,
    onPick: (Any) -> Unit,
) {
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(Modifier.padding(horizontal = Spacing.gutter).navigationBarsPadding(), verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
            Text(stringResource(R.string.add_sheet_title), style = MaterialTheme.typography.titleLarge, modifier = Modifier.semantics { heading() })
            options.chunked(2).forEach { pair ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.md)) {
                    pair.forEach { option -> OptionCard(option, Modifier.weight(1f)) { onPick(option.target) } }
                }
            }
            Column(Modifier.padding(bottom = Spacing.lg)) {}
        }
    }
}

@Composable
private fun OptionCard(
    option: AddOption,
    modifier: Modifier,
    onClick: () -> Unit,
) {
    SipwiseCard(onClick = onClick, modifier = modifier) {
        Column(Modifier.padding(Spacing.md), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
            Icon(option.icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
            Text(stringResource(option.title), style = MaterialTheme.typography.titleSmall)
            Text(stringResource(option.hint), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
