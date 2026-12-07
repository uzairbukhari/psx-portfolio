package app.sipwise.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** The asset classes the add sheet can record entries for (the engine's `assetKind`). */
enum class AssetKind(val wire: String) {
    CASH("cash"),
    CURRENCY("currency"),
    METAL("metal"),
    FUND("fund"),
    PLAN("plan"),
    ;

    companion object {
        fun fromWire(wire: String): AssetKind? = entries.firstOrNull { it.wire == wire }
    }
}

/** One account the entry can go to (`assets.options`). */
@Serializable
data class AssetAccount(
    val id: String,
    val kind: String,
    val name: String,
    val currency: String = "",
    val metal: String = "",
    val provider: String = "",
)

@Serializable
data class AssetPortfolio(
    val id: String,
    val name: String,
    val locked: Boolean = false,
    val accounts: List<AssetAccount> = emptyList(),
)

@Serializable
data class SubFund(val id: String, val name: String)

@Serializable
data class AssetOptions(
    val today: String,
    val portfolios: List<AssetPortfolio>,
    val subFunds: List<SubFund> = emptyList(),
)

/** One existing entry as the form needs it to correct it (`asset.entry.get`). */
@Serializable
data class AssetEntryDetail(
    val found: Boolean,
    val portfolioId: String = "",
    val readOnly: String? = null,
    val assetKind: String = "",
    val assetId: String = "",
    val editingId: String = "",
    val entryType: String = "",
    val date: String = "",
    val note: String = "",
    val amount: String = "",
    val units: String = "",
    val grams: String = "",
    val pkr: String = "",
)

/** One fund of the MUFAP catalogue (`/api/public-data/funds`), enough to pick and add it. */
@Serializable
data class CatalogFund(
    val mufapId: String,
    val amc: String = "",
    val fundName: String,
    val category: String = "",
)

@Serializable
data class FundCatalogResponse(val funds: List<CatalogFund> = emptyList())

/** Funds matching [query] in name or manager; empty query shows nothing. */
fun searchFunds(
    funds: List<CatalogFund>,
    query: String,
    limit: Int = 8,
): List<CatalogFund> {
    val q = query.trim().lowercase()
    if (q.length < 2) return emptyList()
    return funds.filter { it.fundName.lowercase().contains(q) || it.amc.lowercase().contains(q) }.take(limit)
}

/** The entry types each class offers, in display order: the wire value the engine reads. */
fun entryTypes(kind: AssetKind): List<String> =
    when (kind) {
        AssetKind.CASH -> listOf("deposit", "withdraw", "opening")
        AssetKind.CURRENCY, AssetKind.METAL -> listOf("buy", "sell", "opening")
        AssetKind.FUND -> listOf("buy", "redeem", "dividend", "opening")
        AssetKind.PLAN -> listOf("contribution", "redeem", "valuation")
    }

/** What the person typed for one asset entry. The shared TypeScript parses and validates the text. */
data class AssetForm(
    val kind: AssetKind = AssetKind.CASH,
    val portfolioId: String = "",
    val assetId: String = "",
    val entryType: String = "",
    val date: String = "",
    val amount: String = "",
    val units: String = "",
    val grams: String = "",
    val pkr: String = "",
    val note: String = "",
    // A new account.
    val name: String = "",
    val heldAt: String = "bank",
    val currency: String = "USD",
    val metal: String = "gold",
    val karat: String = "24",
    val fund: CatalogFund? = null,
    val provider: String = "other",
    val subFund: String = "",
    val editingId: String = "",
)

/** Parameters for the engine's `asset.entry` op. */
fun assetEntryParams(form: AssetForm): JsonObject =
    buildJsonObject {
        put("assetKind", form.kind.wire)
        put("assetId", form.assetId)
        put("entryType", form.entryType)
        put("date", form.date)
        put("note", form.note)
        put("editingId", form.editingId)
        put("amount", form.amount)
        put("units", form.units)
        put("grams", form.grams)
        put("pkr", form.pkr)
        if (form.assetId.isEmpty()) {
            put("name", form.name)
            put("heldAt", if (form.kind == AssetKind.CURRENCY && form.heldAt != "bank") "cash" else form.heldAt)
            put("currency", form.currency)
            put("metal", form.metal)
            put("karat", form.karat)
            put("provider", form.provider)
            put("subFund", form.subFund)
            form.fund?.let {
                put("mufapId", it.mufapId)
                put("fundName", it.fundName)
                put("amc", it.amc)
                put("category", it.category)
            }
        }
    }

/** The id a Activity line carries for a gold, fund, cash, currency or plan entry: `asset|portfolio|account|entry`. */
data class AssetLine(val portfolioId: String, val assetId: String, val entryId: String)

fun parseAssetLine(id: String): AssetLine? {
    if (!id.startsWith("asset|")) return null
    val parts = id.split('|')
    return if (parts.size == ASSET_LINE_PARTS) AssetLine(parts[1], parts[2], parts[3]) else null
}

private const val ASSET_LINE_PARTS = 4
