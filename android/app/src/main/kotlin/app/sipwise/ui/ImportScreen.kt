package app.sipwise.ui

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.sipwise.R
import app.sipwise.designsystem.ListRow
import app.sipwise.designsystem.Spacing
import app.sipwise.model.ImportPlan
import app.sipwise.model.ImportRow

/** Import a broker statement PDF: choose the file, check what it would change, decide the unclear rows, import. */
@Composable
fun ImportScreen(
    viewModel: ImportViewModel,
    initialUri: Uri?,
    onDone: () -> Unit,
) {
    val ui by viewModel.ui.collectAsStateWithLifecycle()
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri -> if (uri != null) viewModel.load(uri) }
    LaunchedEffect(initialUri) { initialUri?.let(viewModel::load) }
    when (ui.stage) {
        ImportStage.PICK -> PickStage(ui.error, onPick = { picker.launch(arrayOf("application/pdf")) })
        ImportStage.READING -> ReadingStage()
        ImportStage.REVIEW -> ReviewStage(ui, viewModel, onPickAgain = { picker.launch(arrayOf("application/pdf")) })
        ImportStage.DONE -> DoneStage(ui.plan, onDone)
    }
}

@Composable
private fun PickStage(
    error: String?,
    onPick: () -> Unit,
) {
    Column(Modifier.fillMaxSize().padding(Spacing.gutter), verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
        Text(stringResource(R.string.import_title), style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
        Text(stringResource(R.string.import_intro), style = MaterialTheme.typography.bodyMedium)
        Text(stringResource(R.string.import_supported), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(stringResource(R.string.import_private), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
        Button(onClick = onPick, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.import_choose)) }
    }
}

@Composable
private fun ReadingStage() {
    Column(Modifier.fillMaxSize().padding(Spacing.gutter), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        CircularProgressIndicator()
        Text(stringResource(R.string.import_reading), modifier = Modifier.padding(top = Spacing.md))
    }
}

@Composable
private fun DoneStage(
    plan: ImportPlan?,
    onDone: () -> Unit,
) {
    Column(Modifier.fillMaxSize().padding(Spacing.gutter), verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
        Text(stringResource(R.string.import_done_title), style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
        Text(stringResource(R.string.import_done_body, plan?.counts?.imported ?: 0, plan?.broker.orEmpty()))
        Button(onClick = onDone, modifier = Modifier.fillMaxWidth()) { Text(stringResource(R.string.import_done)) }
    }
}

@Composable
private fun ReviewStage(
    ui: ImportUi,
    viewModel: ImportViewModel,
    onPickAgain: () -> Unit,
) {
    val plan = ui.plan
    Column(Modifier.fillMaxSize()) {
        LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(Spacing.gutter), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            item { Text(stringResource(R.string.import_review_title), style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() }) }
            if (ui.portfolios.size > 1) {
                item {
                    LazyRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                        items(ui.portfolios) { p ->
                            FilterChip(selected = p.id == ui.portfolioId, onClick = { viewModel.choosePortfolio(p.id) }, label = { Text(p.name) })
                        }
                    }
                }
            }
            if (plan == null) {
                item { ReadingStage() }
            } else {
                item { Summary(plan) }
                items(plan.warnings) { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
                items(plan.blockers) { Text(it, color = MaterialTheme.colorScheme.error) }
                if (plan.counts.needsDecision > 0) {
                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
                            OutlinedButton(onClick = { viewModel.decideRemaining("import") }) { Text(stringResource(R.string.import_all_remaining)) }
                            TextButton(onClick = { viewModel.decideRemaining("skip") }) { Text(stringResource(R.string.import_skip_remaining)) }
                        }
                    }
                }
                items(plan.rows, key = { it.key }) { row -> RowItem(row, onDecide = { viewModel.decide(row.key, it) }) }
            }
            ui.error?.let { item { Text(it, color = MaterialTheme.colorScheme.error) } }
        }
        Surface(tonalElevation = 3.dp, modifier = Modifier.fillMaxWidth()) {
            Row(Modifier.padding(horizontal = Spacing.gutter, vertical = Spacing.md), horizontalArrangement = Arrangement.spacedBy(Spacing.md), verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = onPickAgain, modifier = Modifier.weight(1f)) { Text(stringResource(R.string.import_other_file)) }
                Button(onClick = viewModel::apply, enabled = plan != null && plan.ready && !plan.noop && !ui.busy) {
                    Text(if (ui.busy) stringResource(R.string.entry_saving) else stringResource(R.string.import_apply, plan?.counts?.imported ?: 0))
                }
            }
        }
    }
}

@Composable
private fun Summary(plan: ImportPlan) {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
        Text(stringResource(R.string.import_summary, plan.broker, plan.counts.new, plan.counts.duplicate), style = MaterialTheme.typography.bodyMedium)
        if (plan.noop && plan.blockers.isEmpty()) Text(stringResource(R.string.import_nothing_new), color = MaterialTheme.colorScheme.primary)
        if (plan.newCompanies.isNotEmpty()) {
            Text(stringResource(R.string.import_new_companies, plan.newCompanies.joinToString(", ")), style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun RowItem(
    row: ImportRow,
    onDecide: (String) -> Unit,
) {
    ListRow(
        title = row.label,
        subtitle = "${row.detail} · ${statusLabel(row.status)}",
        trailing = {
            if (row.status == "duplicate") {
                Text(stringResource(R.string.import_already), style = MaterialTheme.typography.labelMedium)
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                    FilterChip(selected = row.action == "import" && !row.needsDecision, onClick = { onDecide("import") }, label = { Text(stringResource(R.string.import_action_import)) })
                    FilterChip(selected = row.action == "skip" && !row.needsDecision, onClick = { onDecide("skip") }, label = { Text(stringResource(R.string.import_action_skip)) })
                }
            }
        },
    )
}

@Composable
private fun statusLabel(status: String): String =
    when (status) {
        "new" -> stringResource(R.string.import_status_new)
        "duplicate" -> stringResource(R.string.import_status_duplicate)
        "ambiguous" -> stringResource(R.string.import_status_ambiguous)
        "previously-removed", "removed" -> stringResource(R.string.import_status_removed)
        "adjustment" -> stringResource(R.string.import_status_adjustment)
        else -> status
    }
