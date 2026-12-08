// "Export to Excel" (Settings → Data → Export as spreadsheet): one .xlsx file with a sheet each for
// the workouts (one row per set, the CSV's own columns), body weight and measurements, activities
// and the food diary (one row per food). Excel, Numbers, LibreOffice and Google Sheets open it.
//
// An .xlsx is a zip of a few XML parts; lib/zip.js writes it store-only, which every reader takes,
// so this costs no dependency. Cells that read as plain numbers are written as numbers (so a sum
// works); everything else, dates included, as text. The first row is bold and stays in view.
import { zipStore } from './zip.js'
import { WORKOUT_COLUMNS, workoutRows, bodyTable } from './export-csv.js'
import { activitiesOf } from './activities.js'
import { entriesOf, entryTotals } from './nutrition.js'

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const MAX_ROWS = 1048575

/** XML text: the five entities escaped, characters XML 1.0 cannot hold dropped. */
export const xmlText = v => String(v ?? '')
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** The column letters of a 0-based index: 0 → A, 25 → Z, 26 → AA. */
export function colName(i) {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s
  return s
}

const NUM = /^-?(?:0|[1-9]\d{0,14})(?:\.\d+)?$/

function cell(v, ref, style) {
  if (v == null || v === '') return ''
  const s = style ? ` s="${style}"` : ''
  if (typeof v === 'number' ? Number.isFinite(v) : NUM.test(String(v))) return `<c r="${ref}"${s}><v>${Number(v)}</v></c>`
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xmlText(String(v).slice(0, 32767))}</t></is></c>`
}

/** One worksheet's XML: the header in bold and frozen, then the rows. */
export function sheetXml(header, rows) {
  const width = header.map((h, i) => Math.min(50, Math.max(8, String(h).length + 2, ...rows.slice(0, 200).map(r => String(r[i] ?? '').length + 1))))
  const out = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>',
    '<cols>' + width.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>',
    '<sheetData>']
  const all = [header, ...rows].slice(0, MAX_ROWS)
  all.forEach((r, y) => {
    out.push(`<row r="${y + 1}">` + r.map((v, x) => cell(y ? v : String(v), colName(x) + (y + 1), y ? 0 : 1)).join('') + '</row>')
  })
  out.push('</sheetData></worksheet>')
  return out.join('')
}

/** A sheet name Excel accepts: no []:*?/\, at most 31 characters, unique. */
export function sheetName(name, used) {
  let base = String(name || 'Sheet').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet'
  let s = base, i = 2
  while (used.has(s.toLowerCase())) s = base.slice(0, 28) + ' ' + i++
  used.add(s.toLowerCase())
  return s
}

/** The .xlsx of `sheets` ([{ name, header, rows }]) as a Blob. */
export async function buildXlsx(sheets, { now } = {}) {
  const used = new Set()
  const list = sheets.map(s => ({ ...s, name: sheetName(s.name, used) }))
  const enc = s => new Blob([s], { type: 'application/xml' })
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
  const files = [
    ['[Content_Types].xml', head + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + list.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '</Types>'],
    ['_rels/.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ['xl/workbook.xml', head + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
      + list.map((s, i) => `<sheet name="${xmlText(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', head + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
      + list.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', head + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>'
      + '</styleSheet>'],
    ...list.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s.header, s.rows)]),
  ]
  const zip = await zipStore(files.map(([name, text]) => ({ name, blob: enc(text) })), now ? { now } : undefined)
  return new Blob([zip], { type: XLSX_MIME })
}

const inside = (d, from, to) => d && (!from || d >= from) && (!to || d <= to)

/** The activities as rows: date, sport, minutes, km, title, note, source. */
export function activityTable(S, { from = null, to = null } = {}) {
  const rows = activitiesOf(S).filter(a => inside(a.d, from, to)).reverse()
    .map(a => [a.d, a.sport, a.min, a.km ?? '', a.title || '', a.note || '', a.src])
  return { header: ['date', 'sport', 'minutes', 'distance_km', 'title', 'note', 'source'], rows }
}

/** The food diary as rows: one per food, with its calories and macros. */
export function foodTable(S, { from = null, to = null } = {}) {
  const rows = entriesOf(S).filter(e => inside(e.d, from, to)).map(e => {
    const tt = entryTotals(e)
    return [e.d, e.meal, e.name, e.quick ? '' : e.amount, e.quick ? '' : e.unit, tt.kcal ?? '', tt.p ?? '', tt.c ?? '', tt.f ?? '']
  })
  return { header: ['date', 'meal', 'food', 'amount', 'unit', 'kcal', 'protein_g', 'carbs_g', 'fat_g'], rows }
}

/** Every sheet of the export, the ones with no rows left out (the workouts always in). */
export function workbookSheets(S, range = {}, names = {}) {
  const sheets = [{ name: names.workouts || 'Workouts', header: WORKOUT_COLUMNS, rows: workoutRows(S, range) }]
  const body = bodyTable(S, range)
  if (body.rows.length) sheets.push({ name: names.body || 'Body', ...body })
  const act = activityTable(S, range)
  if (act.rows.length) sheets.push({ name: names.activities || 'Activities', ...act })
  const food = foodTable(S, range)
  if (food.rows.length) sheets.push({ name: names.food || 'Food', ...food })
  return sheets
}
