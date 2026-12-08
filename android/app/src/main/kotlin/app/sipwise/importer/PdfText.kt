package app.sipwise.importer

import android.content.Context
import android.net.Uri
import app.sipwise.model.PdfItem
import app.sipwise.model.markPages
import app.sipwise.model.reconstructPageText
import com.tom_roush.pdfbox.android.PDFBoxResourceLoader
import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream

class PdfReadException(
    message: String,
    cause: Throwable? = null,
) : Exception(message, cause)

private const val MAX_BYTES = 30 * 1024 * 1024
private const val BUFFER = 64 * 1024
private const val UNREADABLE = "This PDF could not be read. It may be damaged or password protected."
private const val MAX_PAGES = 300

/** Reads a PDF on the phone and returns its text in reading order, page-marked like the web's extraction. The file never leaves the phone. */
object PdfText {
    suspend fun read(
        context: Context,
        uri: Uri,
    ): String =
        withContext(Dispatchers.IO) {
            PDFBoxResourceLoader.init(context.applicationContext)
            val bytes = load(context, uri)
            try {
                PDDocument.load(bytes).use { doc -> extract(doc) }
            } catch (e: IOException) {
                throw PdfReadException(UNREADABLE, e)
            } catch (e: LinkageError) {
                // An encrypted PDF needs the Bouncy Castle parts left out of this build.
                throw PdfReadException(UNREADABLE, e)
            }
        }

    private fun load(
        context: Context,
        uri: Uri,
    ): ByteArray =
        try {
            val stream = context.contentResolver.openInputStream(uri) ?: throw PdfReadException("The file could not be opened.")
            stream.use { copyLimited(it) }
        } catch (e: IOException) {
            throw PdfReadException(UNREADABLE, e)
        }

    private fun copyLimited(stream: InputStream): ByteArray {
        val out = ByteArrayOutputStream()
        val buffer = ByteArray(BUFFER)
        while (true) {
            val n = stream.read(buffer)
            if (n < 0) break
            if (out.size() + n > MAX_BYTES) throw PdfReadException("This PDF is larger than 30 MB, which is more than a statement should be.")
            out.write(buffer, 0, n)
        }
        return out.toByteArray()
    }

    private fun extract(doc: PDDocument): String {
        if (doc.isEncrypted) throw PdfReadException("This PDF is password protected. Remove the password in your broker's portal and try again.")
        val pages = doc.numberOfPages
        if (pages == 0 || pages > MAX_PAGES) throw PdfReadException("This PDF has $pages pages, which is not a statement the app can read.")
        val text = (1..pages).map { page -> pageText(doc, page) }
        if (text.all { it.isBlank() }) throw PdfReadException("This PDF has no readable text (it may be a scan). Download the statement as a text PDF from your broker.")
        return markPages(text)
    }

    private fun pageText(
        doc: PDDocument,
        page: Int,
    ): String {
        val items = mutableListOf<PdfItem>()
        val stripper =
            object : PDFTextStripper() {
                override fun writeString(
                    text: String,
                    textPositions: MutableList<TextPosition>,
                ) {
                    val first = textPositions.firstOrNull() ?: return
                    val last = textPositions.last()
                    items.add(PdfItem(first.xDirAdj, -first.yDirAdj, last.xDirAdj + last.widthDirAdj, text))
                }
            }
        stripper.startPage = page
        stripper.endPage = page
        stripper.getText(doc)
        return reconstructPageText(items)
    }
}
