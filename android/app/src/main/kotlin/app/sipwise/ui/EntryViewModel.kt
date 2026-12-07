package app.sipwise.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import app.sipwise.ledger.CompanyNotConfirmedException
import app.sipwise.ledger.Ledger
import app.sipwise.ledger.LedgerAction
import app.sipwise.model.DirectoryCompany
import app.sipwise.model.EntryDetail
import app.sipwise.model.EntryCompany
import app.sipwise.model.EntryForm
import app.sipwise.model.EntryKind
import app.sipwise.model.EntryOptions
import app.sipwise.model.EntryTotals
import app.sipwise.model.entryOperation
import app.sipwise.model.isValidSymbol
import java.time.LocalDate
import app.sipwise.model.voidKind
import app.sipwise.network.ApiRequestException
import app.sipwise.session.ConflictException
import app.sipwise.session.EngineException
import app.sipwise.session.VaultLockedException
import app.sipwise.session.decodeView
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

data class EntryUi(
    val options: EntryOptions? = null,
    val editing: Boolean = false,
    val readOnly: String? = null,
    val missing: Boolean = false,
    val confirmVoid: Boolean = false,
    val form: EntryForm = EntryForm(),
    val totals: EntryTotals? = null,
    val busy: Boolean = false,
    val error: String? = null,
    val saved: Boolean = false,
    val directory: List<DirectoryCompany> = emptyList(),
    val query: String = "",
    /** The form as first shown; the screen asks before leaving when it has changed. */
    val baseline: EntryForm = EntryForm(),
)

/** The add-entry form. Parsing, validation and totals all come from the shared TypeScript; this holds the typed text. */
class EntryViewModel(
    private val ledger: Ledger,
    initial: EntryKind = EntryKind.BUY,
    private val editId: String? = null,
    private val initialTicker: String = "",
    private val initialShares: String = "",
    private val initialPrice: String = "",
    private val initialMonth: String = "",
) : ViewModel() {
    private val _ui = MutableStateFlow(EntryUi(form = EntryForm(kind = initial)))
    val ui: StateFlow<EntryUi> = _ui.asStateFlow()

    init {
        viewModelScope.launch {
            try {
                val options = decodeView(EntryOptions.serializer(), ledger.engine.call("entry.options"))
                if (editId != null) {
                    val detail = decodeView(EntryDetail.serializer(), ledger.engine.call("entry.get", mapOf("id" to editId)))
                    _ui.value =
                        if (detail.found) {
                            _ui.value.copy(options = options, editing = true, readOnly = detail.readOnly, form = detail.toForm(), baseline = detail.toForm())
                        } else {
                            _ui.value.copy(options = options, editing = true, missing = true)
                        }
                    refreshTotals(_ui.value.form)
                    return@launch
                }
                val writable = options.portfolios.firstOrNull { !it.locked }
                val owner = options.portfolios.firstOrNull { !it.locked && it.companies.any { c -> c.ticker == initialTicker } } ?: writable
                _ui.value =
                    _ui.value.copy(
                        options = options,
                        form =
                            _ui.value.form.copy(
                                portfolioId = owner?.id.orEmpty(),
                                ticker = if (owner?.companies?.any { it.ticker == initialTicker } == true) initialTicker else "",
                                date = options.today,
                                month = initialMonth,
                                shares = initialShares,
                                price = initialPrice,
                            ),
                    )
                _ui.value = _ui.value.copy(baseline = _ui.value.form)
                refreshTotals(_ui.value.form)
            } catch (e: EngineException) {
                _ui.value = _ui.value.copy(error = e.message)
            }
        }
        viewModelScope.launch { _ui.value = _ui.value.copy(directory = ledger.companyDirectory()) }
    }

    fun setQuery(query: String) {
        _ui.value = _ui.value.copy(query = query)
    }

    /** A company already in the portfolio: fill the price from its last saved quote when the box is empty. */
    fun pickHeld(company: EntryCompany) {
        val form = _ui.value.form
        update(form.copy(newCompany = false, ticker = company.ticker, price = form.price.ifBlank { company.price }))
        _ui.value = _ui.value.copy(query = "")
    }

    /** A company from the shared directory that is not in this portfolio yet: it is added in the same save as the entry. */
    fun pickNew(company: DirectoryCompany) {
        val sectors = _ui.value.options?.sectors.orEmpty()
        val sector = if (company.sector in sectors) company.sector else "Others"
        update(_ui.value.form.copy(newCompany = true, ticker = "", symbol = company.ticker, companyName = company.name, sector = sector))
        _ui.value = _ui.value.copy(query = "")
    }

    fun clearCompany() {
        update(_ui.value.form.copy(newCompany = false, ticker = "", symbol = "", companyName = ""))
    }

    /** Date chips: [daysAgo] before the form's today. */
    fun setDaysAgo(daysAgo: Long) {
        val today = _ui.value.options?.today ?: return
        update(_ui.value.form.copy(date = LocalDate.parse(today).minusDays(daysAgo).toString()))
    }

    /** Puts the estimated broker fees in the fee box. */
    fun useEstimatedFees() {
        val fees = _ui.value.totals?.estimatedFees ?: return
        update(_ui.value.form.copy(fees = java.math.BigDecimal.valueOf(fees).stripTrailingZeros().toPlainString()))
    }

    fun update(form: EntryForm) {
        _ui.value = _ui.value.copy(form = form, error = null)
        refreshTotals(form)
    }

    private fun refreshTotals(form: EntryForm) {
        if (form.kind == EntryKind.DIVIDEND || form.kind == EntryKind.SPLIT) {
            _ui.value = _ui.value.copy(totals = null)
            return
        }
        viewModelScope.launch {
            val args = mapOf("kind" to form.kind.wire, "shares" to form.shares, "price" to form.price, "fees" to form.fees)
            val reply = runCatching { ledger.engine.call("entry.totals", args) }.getOrNull()
            val totals = if (reply == null || reply is JsonNull) null else decodeView(EntryTotals.serializer(), reply)
            _ui.value = _ui.value.copy(totals = totals)
        }
    }

    fun submit() {
        val form = _ui.value.form
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, error = null)
            try {
                val symbol = form.symbol.trim().uppercase()
                val (op, base) = entryOperation(if (form.newCompany) form.copy(ticker = symbol) else form)
                val params = if (form.newCompany) base.withNewCompany(form, symbol) else base
                ledger.apply(form.portfolioId, op, params, form.kind, if (form.newCompany) symbol else form.ticker, if (_ui.value.editing) LedgerAction.CORRECTION else LedgerAction.ENTRY)
                _ui.value = _ui.value.copy(busy = false, saved = true)
            } catch (e: EngineException) {
                fail(e.message)
            } catch (e: ConflictException) {
                fail(e.message)
            } catch (e: VaultLockedException) {
                fail(e.message)
            } catch (e: ApiRequestException) {
                fail(e.message)
            } catch (e: CompanyNotConfirmedException) {
                fail(e.message)
            }
        }
    }

    /** Checks the typed symbol, confirms it on PSX, and returns [this] with the new company to add in the same save. */
    private suspend fun JsonObject.withNewCompany(
        form: EntryForm,
        symbol: String,
    ): JsonObject {
        val known = _ui.value.options?.portfolios?.firstOrNull { it.id == form.portfolioId }?.companies.orEmpty()
        if (!isValidSymbol(symbol)) throw CompanyNotConfirmedException(invalidSymbol)
        if (known.any { it.ticker == symbol }) throw CompanyNotConfirmedException("$symbol is already in your portfolio. Pick it from the list.")
        val quote = ledger.confirmCompany(symbol)
        val company =
            buildJsonObject {
                put("ticker", symbol)
                put("name", form.companyName)
                put("sector", form.sector)
                put("quote", quote)
            }
        return JsonObject(this + ("newCompany" to company))
    }

    fun askVoid(open: Boolean) {
        _ui.value = _ui.value.copy(confirmVoid = open, error = null)
    }

    fun confirmVoid() {
        val form = _ui.value.form
        val id = form.editingId ?: return
        val kind = voidKind(form.kind.wire)
        viewModelScope.launch {
            _ui.value = _ui.value.copy(busy = true, error = null, confirmVoid = false)
            try {
                val params =
                    buildJsonObject {
                        put("entryKind", kind)
                        put("id", id)
                    }
                ledger.apply(form.portfolioId, "void", params, form.kind, form.ticker, LedgerAction.VOID)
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

    private val invalidSymbol = "Enter a valid PSX symbol (2-12 letters or digits)."

    private fun fail(message: String?) {
        _ui.value = _ui.value.copy(busy = false, error = message)
    }
}
