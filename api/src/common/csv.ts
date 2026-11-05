/** Minimal CSV parser supporting quoted fields with embedded commas/newlines. Good enough for small employee-list imports; not a general-purpose CSV library. */
export function parseCsv(text: string, delimiter = ','): string[][] {
  // A UTF-8 byte-order mark (Excel adds one) must not end up glued to the first header.
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      pushField();
    } else if (char === '\n') {
      pushRow();
    } else if (char === '\r') {
      // skip, handled by \n
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    pushRow();
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

/** Comma or semicolon: a French Excel saves "CSV" with semicolons. Decided on the header line (outside quotes is not needed there). */
export function detectDelimiter(text: string): ',' | ';' {
  const header = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).split(/\r?\n/, 1)[0] ?? '';
  return (header.match(/;/g)?.length ?? 0) > (header.match(/,/g)?.length ?? 0) ? ';' : ',';
}

/**
 * One cell of an exported CSV, safe to open in Excel / LibreOffice / Sheets. A text starting with = + - @ (or a tab / carriage
 * return) would be run as a formula — e.g. a name "=HYPERLINK(...)" imported or synced from a directory — so it is prefixed with
 * an apostrophe, which the spreadsheet shows as plain text (OWASP "CSV injection"). Real numbers are left alone (-5 is a number,
 * not a formula). Quotes are doubled and the cell quoted when it holds the delimiter, a quote or a line break.
 */
export function csvCell(value: string | number | null | undefined, delimiter = ','): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return text.includes(delimiter) || /["\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
