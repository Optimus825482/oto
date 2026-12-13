/**
 * Excel (özellikle Türkçe yerel ayarlı) uyumlu CSV üretimi.
 * - UTF-8 BOM: Türkçe karakterler Excel'de bozulmasın.
 * - Ayraç ";": TR Excel liste ayracı.
 * - Ondalık ayracı ",": "12.5" yerine "12,5" yazılır.
 * - Formül enjeksiyonu: =, +, -, @ ile başlayan METİN hücreler ' ile öne alınır.
 * - CRLF satır sonu (RFC 4180).
 */
export const CSV_BOM = "﻿";
export const CSV_DELIMITER = ";";

export type CsvCell = string | number | boolean | Date | null | undefined;

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => CsvCell;
}

const FORMULA_START = /^[=+\-@\t\r]/;

export function formatCsvCell(cell: CsvCell): string {
  if (cell === null || cell === undefined) return "";
  let text: string;
  if (cell instanceof Date) {
    text = Number.isNaN(cell.getTime()) ? "" : cell.toISOString();
  } else if (typeof cell === "number") {
    if (!Number.isFinite(cell)) return "";
    // Sayılar güvenlidir (negatif sayı formül değildir); ondalık virgül.
    return String(cell).replace(".", ",");
  } else if (typeof cell === "boolean") {
    text = cell ? "Evet" : "Hayır";
  } else {
    text = cell;
    if (FORMULA_START.test(text)) text = `'${text}`;
  }
  if (/[";\r\n]/.test(text)) {
    text = `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[]): string {
  const lines = [columns.map((c) => formatCsvCell(c.header)).join(CSV_DELIMITER)];
  for (const row of rows) {
    lines.push(columns.map((c) => formatCsvCell(c.value(row))).join(CSV_DELIMITER));
  }
  return CSV_BOM + lines.join("\r\n") + "\r\n";
}

export function csvResponse(csv: string, filename: string): Response {
  return new Response(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
