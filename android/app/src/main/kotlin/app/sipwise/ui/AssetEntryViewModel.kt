package app.sipwise.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.sipwise.ledger.Ledger
import app.sipwise.ledger.LedgerAction
import app.sipwise.model.AssetAccount
import app.sipwise.model.AssetEntryDetail
import app.sipwise.model.AssetForm
import app.sipwise.model.AssetKind
import app.sipwise.model.AssetOptions
import app.sipwise.model.CatalogFund
import app.sipwise.model.assetEntryParams
import app.sipwise.model.entryTypes
import app.sipwise.network.ApiRequestException
import app.sipwise.session.ConflictException
import app.sipwise.session.EngineException
import app.sipwise.session.VaultLockedException
import app.sipwise.session.decodeView
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.time.LocalDate

data class AssetEntryUi(
    val options: AssetOptions? = null,
    val form: AssetForm = AssetForm(),
    val baseline: AssetForm = AssetForm(),
    val editing: Boolean = false,
    val readOnly: String? = null,
    val missing: Boolean = false,
    val funds: List<CatalogFund> = emptyList(),
    val query: String = "",
    val busy: Boolean = false,
    val error: String? = null,
    val saved: Boolean = false,
    val confirmVoid: Boolean = false,
)

/**
 * Adds or corrects one entry of a cash, currency, gold, fund or savings-plan account. The shared TypeScript checks the
 * numbers and the balance rules; this holds the typed text and talks to the ledger.
 */
class AssetEntryViewModel(
    private val ledger: Ledger,
    private val kind: AssetKind,
    private val portfolioId: String = "",
    private val assetId: String = "",
    private val entryId: String = "",
) : ViewModel() {
    private val _ui = MutableStateFlow(AssetEntryUi(form = AssetForm(kind = kind)))
    val ui: StateFlow<AssetEntryUi> = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            try {
                val options = decodeView(AssetOptions.serializer(), ledger.engine.call("assets.options"))
                if (entryId.isNotEmpty()) {
                    val detail =
                        decodeView(
                            AssetEntryDetail.serializer(),
                            ledger.engine.call("asset.entry.get", mapOf("portfolio" to portfolioId, "assetId" to assetId, "entryId" to entryId)),
                        )
                    val form = detail.toForm()
                    _ui.value =
                        if (detail.found) {
                            _ui.value.copy(options = options, editing = true, readOnly = detail.readOnly, form = form, baseline = form)
                        } else {
                            _ui.value.copy(options = options, editing = true, missing = true)
                        }
                    return@launch
                }
                val owner = options.portfolios.firstOrNull { it.id == portfolioId && !it.locked } ?: options.portfolios.firstOrNull { !it.locked }
                val account = pickDefaultAccount(owner?.accounts.orEmpty())
                val form =
                    AssetForm(
                        kind = kind,
                        portfolioId = owner?.id.orEmpty(),
                        assetId = assetId.ifEmpty { account?.id.orEmpty() },
                        entryType = entryTypes(kind).first(),
                        date = options.today,
                        currency = account?.currency?.ifEmpty { null } ?: "USD",
                    )
                _ui.value = _ui.value.copy(options = options, form = form, baseline = form)
            } catch (e: EngineException) {
                _ui.value = _ui.value.copy(error = e.message)
            }
        }
        if (kind == AssetKind.FUND) viewModelScope.launch { _ui.value = _ui.value.copy(funds = ledger.fundCatalog()) }
    }

    /** With exactly one account of this kind there is nothing to choose, so it is picked. */
    private fun pickDefaultAccount(accounts: List<AssetAccount>): AssetAccount? = accounts.filter { it.kind == kind.wire }.singleOrNull()

    private fun AssetEntryDetail.toForm() =
        AssetForm(
            kind = AssetKind.fromWire(assetKind) ?: kind,
            portfolioId = portfolioId,
            assetId = assetId,
            entryType = entryType,
            date = date,
            amount = amount,
            units = units,
            grams = grams,
            pkr = pkr,
            note = note,
            editingId = editingId,
        )

    fun update(form: AssetForm) {
        _ui.value = _ui.value.copy(form = form, error = null)
    }

    fun setQuery(query: String) {
        _ui.value = _ui.value.copy(query = query)
    }

    fun pickFund(fund: CatalogFund) {
        val owner = _ui.value.options?.portfolios?.firstOrNull { it.id == _ui.value.form.portfolioId }
        val existing = owner?.accounts?.firstOrNull { it.kind == "fund" && it.name == fund.fundName }
        update(_ui.value.form.copy(fund = fund, assetId = existing?.id.orEmpty(), name = fund.fundName))
        _ui.value = _ui.value.copy(query = "")
    }

    fun setDaysAgo(daysAgo: Long) {
        val today = _ui.value.options?.today ?: return
        update(_ui.value.form.copy(date = LocalDate.parse(today).minusDays(daysAgo).toString()))
    }

    private fun label(): String {
        val form = _ui.value.form
        val account =
            _ui.value.options?.portfolios?.firstOrNull { it.id == form.portfolioId }?.accounts?.firstOrNull { it.id == form.assetId }
        return account?.name ?: form.fund?.fundName ?: form.name.ifBlank { form.currency.takeIf { form.kind == AssetKind.CURRENCY } ?: form.kind.wire }
    }

    fun submit() {
        val form = _ui.value.form
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, error = null)
            try {
                ledger.apply(form.portfolioId, "asset.entry", assetEntryParams(form), null, label(), LedgerAction.ASSET)
                _ui.value = _ui.value.copy(busy = false, saved = true)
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

    fun askVoid(open: Boolean) {
        _ui.value = _ui.value.copy(confirmVoid = open, error = null)
    }

    fun confirmVoid() {
        val form = _ui.value.form
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, error = null, confirmVoid = false)
            try {
                val params =
                    buildJsonObject {
                        put("assetId", form.assetId)
                        put("entryId", form.editingId)
                    }
                ledger.apply(form.portfolioId, "asset.void", params, null, label(), LedgerAction.VOID)
                _ui.value = _ui.value.copy(busy = false, saved = true)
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
