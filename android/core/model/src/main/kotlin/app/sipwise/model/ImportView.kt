package app.sipwise.model

import kotlinx.serialization.Serializable

/** Reply of `import.parse`: the parsed statement (kept as JSON for the next calls) or why it could not be read. */
@Serializable
data class ImportParseReply(
    val ok: Boolean = false,
    val error: String? = null,
    val parsed: kotlinx.serialization.json.JsonElement? = null,
)

@Serializable
data class ImportCounts(
    val new: Int = 0,
    val duplicate: Int = 0,
    val needsDecision: Int = 0,
    val imported: Int = 0,
)

@Serializable
data class ImportRow(
    val key: String,
    val label: String,
    val detail: String = "",
    val status: String = "new",
    val action: String = "skip",
    val needsDecision: Boolean = false,
)

@Serializable
data class ImportPlan(
    val kind: String = "",
    val broker: String = "",
    val ready: Boolean = false,
    val noop: Boolean = false,
    val counts: ImportCounts = ImportCounts(),
    val rows: List<ImportRow> = emptyList(),
    val newCompanies: List<String> = emptyList(),
    val warnings: List<String> = emptyList(),
    val blockers: List<String> = emptyList(),
)

@Serializable
data class ImportPlanReply(
    val ok: Boolean = false,
    val error: String? = null,
    val plan: ImportPlan? = null,
)
