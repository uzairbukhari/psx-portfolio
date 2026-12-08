package app.sipwise.ui

import android.app.Application
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.sipwise.importer.PdfReadException
import app.sipwise.importer.PdfText
import app.sipwise.ledger.Ledger
import app.sipwise.ledger.LedgerAction
import app.sipwise.model.AssetOptions
import app.sipwise.model.AssetPortfolio
import app.sipwise.model.ImportParseReply
import app.sipwise.model.ImportPlan
import app.sipwise.model.ImportPlanReply
import app.sipwise.network.ApiRequestException
import app.sipwise.session.ConflictException
import app.sipwise.session.EngineException
import app.sipwise.session.VaultLockedException
import app.sipwise.session.decodeView
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

enum class ImportStage { PICK, READING, REVIEW, DONE }

data class ImportUi(
    val stage: ImportStage = ImportStage.PICK,
    val portfolios: List<AssetPortfolio> = emptyList(),
    val portfolioId: String = "",
    val plan: ImportPlan? = null,
    val decisions: Map<String, String> = emptyMap(),
    val busy: Boolean = false,
    val error: String? = null,
)

/**
 * Reads a broker statement PDF on the phone (text extraction here, the broker layouts and matching in the shared
 * TypeScript), shows what importing would change and applies it only after the person has decided each unclear row.
 */
class ImportViewModel(
    private val app: Application,
    private val ledger: Ledger,
) : ViewModel() {
    private val _ui = MutableStateFlow(ImportUi())
    val ui: StateFlow<ImportUi> = _ui.asStateFlow()
    private var parsed: JsonElement? = null
    private var loadedUri: String? = null

    init {
        viewModelScope.launch {
            try {
                val options = decodeView(AssetOptions.serializer(), ledger.engine.call("assets.options"))
                val writable = options.portfolios.filter { !it.locked }
                val scope = ledger.scope.value
                val first = writable.firstOrNull { it.id == scope } ?: writable.firstOrNull()
                _ui.value = _ui.value.copy(portfolios = writable, portfolioId = first?.id.orEmpty())
            } catch (e: EngineException) {
                _ui.value = _ui.value.copy(error = e.message)
            }
        }
    }

    /** Reads the file once; a second call with the same file (a recomposition) does nothing. */
    fun load(uri: Uri) {
        if (loadedUri == uri.toString()) return
        loadedUri = uri.toString()
        viewModelScope.launch {
            _ui.value = _ui.value.copy(stage = ImportStage.READING, error = null, plan = null, decisions = emptyMap())
            try {
                val text = PdfText.read(app, uri)
                val reply = decodeView(ImportParseReply.serializer(), ledger.engine.call("import.parse", mapOf("text" to text)))
                if (!reply.ok || reply.parsed == null) {
                    back(reply.error ?: "This PDF could not be read.")
                    return@launch
                }
                parsed = reply.parsed
                _ui.value = _ui.value.copy(stage = ImportStage.REVIEW)
                replan()
            } catch (e: PdfReadException) {
                back(e.message)
            } catch (e: EngineException) {
                back(e.message)
            }
        }
    }

    private fun back(message: String?) {
        loadedUri = null
        _ui.value = _ui.value.copy(stage = ImportStage.PICK, error = message, busy = false)
    }

    fun choosePortfolio(id: String) {
        _ui.value = _ui.value.copy(portfolioId = id, decisions = emptyMap())
        viewModelScope.launch { replan() }
    }

    fun decide(
        key: String,
        action: String,
    ) {
        _ui.value = _ui.value.copy(decisions = _ui.value.decisions + (key to action))
        viewModelScope.launch { replan() }
    }

    /** One choice for every row still waiting for a decision. */
    fun decideRemaining(action: String) {
        val rows = _ui.value.plan?.rows.orEmpty().filter { it.needsDecision }
        _ui.value = _ui.value.copy(decisions = _ui.value.decisions + rows.associate { it.key to action })
        viewModelScope.launch { replan() }
    }

    private suspend fun replan() {
        val statement = parsed ?: return
        val state = _ui.value
        try {
            val decisions = buildJsonObject { state.decisions.forEach { (k, v) -> put(k, v) } }
            val args = mapOf("portfolio" to state.portfolioId, "parsed" to statement.toString(), "decisions" to decisions.toString())
            val reply = decodeView(ImportPlanReply.serializer(), ledger.engine.call("import.plan", args))
            _ui.value = _ui.value.copy(plan = reply.plan, error = if (reply.ok) null else reply.error)
        } catch (e: EngineException) {
            _ui.value = _ui.value.copy(error = e.message)
        }
    }

    fun apply() {
        val state = _ui.value
        val statement = parsed ?: return
        viewModelScope.launch {
            _ui.value = state.copy(busy = true, error = null)
            try {
                val params =
                    buildJsonObject {
                        put("parsed", statement)
                        put("decisions", buildJsonObject { state.decisions.forEach { (k, v) -> put(k, JsonPrimitive(v)) } })
                    }
                ledger.apply(state.portfolioId, "import.apply", params, null, state.plan?.broker.orEmpty(), LedgerAction.ASSET)
                _ui.value = _ui.value.copy(busy = false, stage = ImportStage.DONE)
            } catch (e: EngineException) {
                fail(e.message)
            } catch (e: ConflictException) {
                fail(e.message)
            } catch (e: VaultLockedException) {
                fail(e.message)
            } catch (e: ApiRequestException) {
                fail(e.message)
            }
        }
    }

    private fun fail(message: String?) {
        _ui.value = _ui.value.copy(busy = false, error = message)
    }
}
