package app.sipwise.model

import kotlin.test.Test
import kotlin.test.assertEquals

class PdfLayoutTest {
    @Test
    fun `items on one line are ordered left to right and separated by a gap`() {
        val items =
            listOf(
                PdfItem(100f, 700f, 140f, "100.00"),
                PdfItem(20f, 701f, 60f, "Buy MEBL"),
                PdfItem(60f, 700f, 80f, "10"),
                PdfItem(20f, 680f, 50f, "Total"),
            )
        assertEquals("Buy MEBL10 100.00\nTotal", reconstructPageText(items))
    }

    @Test
    fun `empty items are dropped and lines run top to bottom`() {
        val items = listOf(PdfItem(10f, 100f, 20f, "low"), PdfItem(10f, 300f, 20f, "high"), PdfItem(30f, 300f, 40f, ""))
        assertEquals("high\nlow", reconstructPageText(items))
    }

    @Test
    fun `pages are marked the way the statement parsers expect`() {
        assertEquals("\n--- PDF PAGE 1 ---\nA\n\n--- PDF PAGE 2 ---\nB\n", markPages(listOf("A", "B ")))
    }
}
