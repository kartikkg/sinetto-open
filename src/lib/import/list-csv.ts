import { parseCsv } from "./csv";

/**
 * A spreadsheet (saved as CSV) turned into lines for "Paste titles": one
 * title per row, with its year and kind when the sheet has them. Finds the
 * header row among the first few (a Letterboxd list export has a block of
 * list details above the films), and falls back to the first column when
 * there's no header at all.
 */

const TITLE = /^(name|title|film|movie|series|show|tv show|film title|movie title|original title)$/;
const YEAR = /^(year|release year|released|release date|first air date|date released)$/;
const KIND = /^(type|kind|media type|media|category|format)$/;

const HEADER_ROWS = 12;

export function csvToTitleLines(text: string): string[] {
  // parseCsv takes the first row as the header; here any of the first few may be.
  const { headers, raw } = parseCsv(text);
  const rows = [headers, ...raw].filter((r) => r.some((cell) => cell.trim()));
  if (rows.length === 0) return [];

  // The header with a title column; a later one with a year column wins (Letterboxd: list details, then films).
  let headerIndex = -1;
  for (let i = 0; i < Math.min(rows.length, HEADER_ROWS); i++) {
    const cells = rows[i].map((c) => c.trim().toLowerCase());
    if (!cells.some((c) => TITLE.test(c))) continue;
    if (headerIndex === -1 || cells.some((c) => YEAR.test(c))) headerIndex = i;
  }

  const lines: string[] = [];
  if (headerIndex === -1) {
    for (const row of rows) {
      const first = row.find((c) => c.trim())?.trim();
      if (first) lines.push(first);
    }
    return lines;
  }

  const header = rows[headerIndex].map((c) => c.trim().toLowerCase());
  const titleAt = header.findIndex((c) => TITLE.test(c));
  const yearAt = header.findIndex((c) => YEAR.test(c));
  const kindAt = header.findIndex((c) => KIND.test(c));
  for (const row of rows.slice(headerIndex + 1)) {
    const title = row[titleAt]?.trim();
    if (!title) continue;
    const year = yearAt >= 0 ? row[yearAt]?.match(/\b(18|19|20)\d{2}\b/)?.[0] : undefined;
    const kind = kindAt >= 0 ? row[kindAt]?.trim().toLowerCase() : "";
    const prefix = /tv|series|show|episode/.test(kind) ? "tv: " : /movie|film/.test(kind) ? "film: " : "";
    lines.push(`${prefix}${title}${year ? ` (${year})` : ""}`);
  }
  return lines;
}
