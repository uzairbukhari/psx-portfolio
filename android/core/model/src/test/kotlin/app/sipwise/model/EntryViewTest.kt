package app.sipwise.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonPrimitive
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class EntryViewTest {
    @Test
    fun aBuyBecomesATradeWithEveryTypedField() {
        val form = EntryForm(EntryKind.BUY, "p1", "LUCK", "2026-10-01", shares = "10", price = "100", fees = "5", month = "2026-10", note = "n")
        val (op, params) = entryOperation(form)
        assertEquals("trade", op)
        assertEquals("buy", params["kind"]?.jsonPrimitive?.content)
        assertEquals("10", params["shares"]?.jsonPrimitive?.content)
        assertFalse("editingId" in params)
    }

    @Test
    fun aSellNeverCarriesASipMonth() {
        val form = EntryForm(EntryKind.SELL, "p1", "LUCK", "2026-10-01", shares = "5", price = "120", month = "2026-10")
        val (_, params) = entryOperation(form)
        assertEquals("", params["month"]?.jsonPrimitive?.content)
    }

    @Test
    fun dividendsAndSplitsUseTheirOwnFields() {
        val dividend = entryOperation(EntryForm(EntryKind.DIVIDEND, ticker = "MEBL", date = "2026-10-02", perShare = "4.5", editingId = "e1"))
        assertEquals("dividend", dividend.first)
        assertEquals("4.5", dividend.second["perShare"]?.jsonPrimitive?.content)
        assertEquals("e1", dividend.second["editingId"]?.jsonPrimitive?.content)
        assertFalse("shares" in dividend.second)
        val split = entryOperation(EntryForm(EntryKind.SPLIT, ticker = "MEBL", oldShares = "1", newShares = "2"))
        assertEquals("split", split.first)
        assertEquals("2", split.second["newShares"]?.jsonPrimitive?.content)
    }

    @Test
    fun decodesTheEntryOptionsTheEngineReturns() {
        val json = """{"today":"2026-10-15","month":"2026-10","portfolios":[{"id":"a","name":"Core","locked":false,"companies":[{"ticker":"LUCK","name":"Lucky","sector":"Cement"}]}]}"""
        val options = Json { ignoreUnknownKeys = true }.decodeFromString(EntryOptions.serializer(), json)
        assertEquals("LUCK", options.portfolios.single().companies.single().ticker)
    }

    @Test
    fun `turns an entry detail back into a form`() {
        val detail = EntryDetail(found = true, portfolioId = "p", id = "t-1", entryKind = "trade", kind = "sell", ticker = "MEBL", date = "2026-01-02", shares = "10", price = "5")
        val form = detail.toForm()
        assertEquals(EntryKind.SELL, form.kind)
        assertEquals("t-1", form.editingId)
        assertEquals("p", form.portfolioId)
    }

    @Test
    fun aPsxSymbolIsTwoToTwelveUppercaseLettersOrDigits() {
        assertTrue(isValidSymbol("MEBL"))
        assertTrue(isValidSymbol("K2"))
        assertFalse(isValidSymbol("A"))
        assertFalse(isValidSymbol("TOOLONGSYMBOL1"))
        assertFalse(isValidSymbol("ME BL"))
    }

    @Test
    fun directorySearchRanksTickerPrefixFirst() {
        val list =
            listOf(
                DirectoryCompany("LCI", "Lucky Core Industries", "Chemical"),
                DirectoryCompany("LUCK", "Lucky Cement", "Cement"),
                DirectoryCompany("HUBC", "Hub Power, lucky name", "Power"),
            )
        assertEquals(listOf("LUCK", "HUBC"), searchDirectory(list, "luc", limit = 2).map { it.ticker })
        assertTrue(searchDirectory(list, "  ").isEmpty())
    }

    @Test
    fun anAssetLineIdSplitsIntoPortfolioAccountAndEntry() {
        assertEquals(AssetLine("p1", "a1", "e1"), parseAssetLine("asset|p1|a1|e1"))
        assertEquals(null, parseAssetLine("trade-1"))
        assertEquals(null, parseAssetLine("asset|p1|a1"))
    }

    @Test
    fun fundSearchNeedsTwoLettersAndMatchesNameOrManager() {
        val funds = listOf(CatalogFund("1", "Meezan", "Meezan Islamic Fund"), CatalogFund("2", "ABL", "ABL Cash Fund"))
        assertEquals(listOf("1"), searchFunds(funds, "islamic").map { it.mufapId })
        assertEquals(listOf("2"), searchFunds(funds, "abl").map { it.mufapId })
        assertTrue(searchFunds(funds, "m").isEmpty())
    }
}
