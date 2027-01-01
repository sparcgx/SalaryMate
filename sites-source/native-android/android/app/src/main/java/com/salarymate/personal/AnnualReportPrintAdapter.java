package com.salarymate.personal;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.pdf.PdfDocument;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.pdf.PrintedPdfDocument;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;
import java.util.concurrent.Executor;

/**
 * A single payroll table with 1–12 months. Android can repeat layout or write
 * after a preview. Never re-read the current WebView, ledger, or navigation state.
 */
final class AnnualReportPrintAdapter extends PrintDocumentAdapter {
    private static final int COLUMNS = 7;
    private static final int INK = 0xff173642, SECONDARY = 0xff355561, ACCENT = 0xff006d66;
    private final Context context;
    private final Executor worker;
    private final String title, scope, unit, note;
    private final String[][] rows;
    private PrintAttributes attributes;

    AnnualReportPrintAdapter(Context context, JSONObject data, Executor worker) throws JSONException {
        this.context = context.getApplicationContext();
        this.worker = worker;
        title = field(data.get("title"), 80);
        scope = field(data.get("scope"), 2048);
        unit = field(data.get("unit"), 80);
        note = field(data.get("note"), 512);
        JSONArray list = data.getJSONArray("rows");
        if (list.length() < 3 || list.length() > 14) throw new IllegalArgumentException();
        rows = new String[list.length()][COLUMNS];
        for (int i = 0; i < rows.length; i++) {
            JSONArray row = list.getJSONArray(i);
            if (row.length() != COLUMNS) throw new IllegalArgumentException();
            for (int j = 0; j < COLUMNS; j++) rows[i][j] = field(row.get(j), 48);
        }
    }

    private static String field(Object value, int limit) {
        if (!(value instanceof String s) || s.isEmpty() || s.length() > limit) {
            throw new IllegalArgumentException();
        }
        return s.replaceAll("[\\p{Cntrl}]+", " ");
    }

    @Override
    public void onLayout(PrintAttributes before, PrintAttributes after, CancellationSignal cancel,
                         LayoutResultCallback callback, Bundle extras) {
        if (cancel.isCanceled()) { callback.onLayoutCancelled(); return; }
        attributes = after;
        callback.onLayoutFinished(new PrintDocumentInfo.Builder("SalaryMate_Annual.pdf")
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).setPageCount(1).build(),
                !after.equals(before));
    }

    @Override
    public void onWrite(PageRange[] pages, ParcelFileDescriptor destination, CancellationSignal cancel,
                        WriteResultCallback callback) {
        PrintAttributes settings = attributes;
        worker.execute(() -> {
            boolean selected = false;
            for (PageRange range : pages) if (range.getStart() == 0) selected = true;
            try (OutputStream stream = new ParcelFileDescriptor.AutoCloseOutputStream(destination)) {
                if (!cancel.isCanceled() && selected) writePdf(settings, stream, cancel);
            } catch (IOException | RuntimeException failure) {
                if (cancel.isCanceled()) callback.onWriteCancelled();
                else callback.onWriteFailed("無法產生薪資報表");
                return;
            }
            if (cancel.isCanceled()) callback.onWriteCancelled();
            else callback.onWriteFinished(selected ? new PageRange[]{new PageRange(0,0)} : new PageRange[0]);
        });
    }

    void writePdf(PrintAttributes settings, OutputStream stream, CancellationSignal cancel) throws IOException {
        PrintedPdfDocument document = new PrintedPdfDocument(context, settings);
        try {
            PdfDocument.Page page = document.startPage(0);
            try {
                draw(page.getCanvas(), document.getPageContentRect().width(), document.getPageContentRect().height());
            } finally {
                document.finishPage(page);
            }
            if (!cancel.isCanceled()) document.writeTo(stream);
        } finally {
            document.close();
        }
    }

    private static TextPaint style(float size, int color, boolean bold) {
        TextPaint paint = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
        paint.setTextLocale(Locale.TAIWAN);
        paint.setTextSize(size);
        paint.setFakeBoldText(bold);
        paint.setColor(color);
        return paint;
    }

    private static StaticLayout paragraph(String value, int width, float size) {
        return StaticLayout.Builder.obtain(value, 0, value.length(), style(size, SECONDARY, false), width)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(3, 1).build();
    }

    private void draw(Canvas canvas, int width, int height) {
        if (width <= 0 || height <= 0) throw new IllegalArgumentException();
        // Points in a logical landscape page, scaled to the selected printer's
        // content rectangle, including when the user switches to portrait.
        int tableWidth = 720;
        int rowHeight = 25;
        StaticLayout subtitle = paragraph(scope, tableWidth, 11.5f);
        StaticLayout footnote = paragraph(note, tableWidth, 10);
        float tableY = 58 + subtitle.getHeight();
        float noteY = tableY + rows.length * rowHeight + 12;
        float fullHeight = noteY + footnote.getHeight() + 12;
        float scale = Math.min(width / (tableWidth + 40f), height / (fullHeight + 40f));
        canvas.save();
        canvas.translate((width - tableWidth * scale) / 2f, 20 * scale);
        canvas.scale(scale, scale);
        TextPaint accent = style(12, ACCENT, true);
        accent.setTextAlign(Paint.Align.RIGHT);
        canvas.drawText(title, 0, 20, style(18, INK, true));
        canvas.drawText("薪伴 SalaryMate", tableWidth, 20, accent);
        canvas.drawRect(0, 29, tableWidth, 31, accent);
        canvas.save();
        canvas.translate(0, 37);
        subtitle.draw(canvas);
        canvas.restore();
        TextPaint units = style(10, SECONDARY, false);
        units.setTextAlign(Paint.Align.RIGHT);
        canvas.drawText(unit, tableWidth, tableY - 7, units);
        Paint background = new Paint();
        TextPaint cell = style(11.5f, INK, false);
        cell.setTextAlign(Paint.Align.RIGHT);
        float first = 66, column = (tableWidth - first) / (COLUMNS - 1);
        for (int r = 0; r < rows.length; r++) {
            float y = tableY + r * rowHeight;
            boolean header = r == 0, total = r == rows.length - 1;
            background.setColor(header || total ? 0xffe5f4f1 : (r % 2 == 0 ? 0xfff4f7f9 : 0xffffffff));
            canvas.drawRect(0, y, tableWidth, y + rowHeight, background);
            cell.setColor(total ? ACCENT : INK);
            cell.setFakeBoldText(header || total);
            for (int c = 0; c < COLUMNS; c++) {
                String text = rows[r][c];
                float room = (c == 0 ? first : column) - 12;
                cell.setTextSize(11.5f);
                float length = cell.measureText(text);
                if (length > room) cell.setTextSize(11.5f * room / length);
                canvas.drawText(text, first + c * column - 6, y + 17, cell);
            }
        }
        canvas.translate(0, noteY);
        footnote.draw(canvas);
        canvas.restore();
    }
}
