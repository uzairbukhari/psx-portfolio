package app.sipwise.model

import kotlin.math.abs

/** One run of text from a PDF page: where it starts, where it ends and the text. y grows upward, like the web's extraction. */
data class PdfItem(val x: Float, val y: Float, val end: Float, val text: String)

private const val Y_TOLERANCE = 2f
private const val GAP = 0.5f

/**
 * Reading-order text of one page: items on the same line (y within 2 points) joined left to right with a space where
 * there is a gap. Mirrors `lib/pdf-layout.mjs`, so the shared statement parsers see the same text as on the web.
 */
fun reconstructPageText(items: List<PdfItem>): String {
    class Row(val y: Float, val parts: MutableList<PdfItem> = mutableListOf())
    val rows = mutableListOf<Row>()
    for (item in items) {
        if (item.text.isEmpty()) continue
        val row = rows.firstOrNull { abs(it.y - item.y) <= Y_TOLERANCE } ?: Row(item.y).also { rows.add(it) }
        row.parts.add(item)
    }
    return rows.sortedByDescending { it.y }.joinToString("\n") { row ->
        val line = StringBuilder()
        var cursor: Float? = null
        for (part in row.parts.sortedBy { it.x }) {
            val before = cursor
            if (needsSpace(line, before, part.x)) line.append(' ')
            line.append(part.text)
            cursor = part.end
        }
        line.toString()
    }
}

private fun needsSpace(
    line: CharSequence,
    cursor: Float?,
    x: Float,
): Boolean = cursor != null && x - cursor > GAP && line.isNotEmpty() && !line.last().isWhitespace()

/** Pages joined with the `--- PDF PAGE n ---` markers the statement parsers split on. */
fun markPages(pages: List<String>): String = pages.mapIndexed { i, text -> "\n--- PDF PAGE ${i + 1} ---\n${text.trim()}\n" }.joinToString("")
