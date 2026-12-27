// Tables a teacher can take away: CSV, an Excel workbook, or paper. An .xlsx
// file is a small zip of XML, so nothing more than the zip library is needed.
export type Cell = string | number | null | undefined;
export type Sheet = { name: string; rows: Cell[][]; /** Rows at the top that are headings. */ head?: number; /** Column numbers shown as a percentage. The values are 0 to 1. */ percent?: number[] };

/** A spreadsheet must not run something a pupil typed as a formula. */
const safe = (v: Cell) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v);
export function csvOf(sheets: Sheet[]): string {
  const cell = (v: Cell) => { const s = String(safe(v) ?? ''); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const part = (s: Sheet) => s.rows.map((r, i) => r.map((v, c) => cell(s.percent?.includes(c) && typeof v === 'number' && i >= (s.head ?? 1) ? Math.round(v * 100) + '%' : v)).join(',')).join('\r\n');
  return '\uFEFF' + sheets.map((s) => (sheets.length > 1 ? cell(s.name) + '\r\n' : '') + part(s)).join('\r\n\r\n') + '\r\n';
}

// eslint-disable-next-line no-control-regex
const xml = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const column = (n: number): string => (n >= 26 ? column(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + (n % 26));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG = 'http://schemas.openxmlformats.org/package/2006', MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
export async function xlsxOf(sheets: Sheet[]): Promise<Uint8Array> {
  const { strToU8, zipSync } = await import('fflate');
  // Excel allows 31 characters, no []:*?/\ and no two sheets with one name.
  const names: string[] = [];
  for (const s of sheets) { const base = s.name.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 28) || 'Sheet'; let n = base; for (let i = 2; names.includes(n); i++) n = `${base} ${i}`; names.push(n); }
  const sheet = (s: Sheet) => {
    const head = s.head ?? 1, wide = Math.max(1, ...s.rows.map((r) => r.length));
    const cols = Array.from({ length: wide }, (_, c) => Math.min(60, Math.max(9, ...s.rows.slice(0, 200).map((r) => String(r[c] ?? '').length + 2))));
    const rows = s.rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => {
      const at = column(c) + (i + 1), style = i < head ? 1 : s.percent?.includes(c) ? 2 : 0;
      return v === null || v === undefined || v === '' ? '' : typeof v === 'number' && Number.isFinite(v) ? `<c r="${at}" s="${style}"><v>${v}</v></c>` : `<c r="${at}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(String(v))}</t></is></c>`;
    }).join('')}</row>`).join('');
    return `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews><sheetView workbookViewId="0">${head ? `<pane ySplit="${head}" topLeftCell="A${head + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData></worksheet>`;
  };
  const files: Record<string, string> = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets>${names.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${PKG}/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${HEAD}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf fontId="1" xfId="0" applyFont="1"/><xf numFmtId="9" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheet(s); });
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

export const fileName = (s: string) => s.replace(/[^\p{L}\p{N} _-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'itcraft';
export async function saveTable(kind: 'csv' | 'xlsx', name: string, sheets: Sheet[]) {
  const blob = kind === 'csv' ? new Blob([csvOf(sheets)], { type: 'text/csv;charset=utf-8' }) : new Blob([(await xlsxOf(sheets)) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${fileName(name)}.${kind}`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
