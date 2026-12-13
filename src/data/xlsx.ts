import { strToU8, zipSync } from 'fflate'

export type Cell = string | number | Date | undefined | null
export type Column = [header: string, width: number, format?: string]
export interface Worksheet { title: string; columns: Column[]; rows: Cell[][] }

const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const schema = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const relations = 'http://schemas.openxmlformats.org/package/2006/relationships'
const typeRoot = 'application/vnd.openxmlformats-officedocument.spreadsheetml.'
const dayMs = 86400000
const formats: Record<string, number> = { 'yyyy-mm-dd': 2, 'yyyy-mm-dd hh:mm:ss': 3, '0.##': 4 }

function escapeXml(value: string) {
  // XML 1.0 excludes these control characters from cell text.
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function columnName(index: number) {
  let position = index + 1
  let name = ''
  while (position > 0) {
    position--
    name = String.fromCharCode(65 + position % 26) + name
    position = Math.floor(position / 26)
  }
  return name
}

function renderCell(value: Cell, reference: string, style: number) {
  if (value == null) return '<c r="' + reference + '" s="' + style + '"/>'
  const cell = '<c r="' + reference + '" s="' + style + '"'
  if (value instanceof Date) return cell + '><v>' + (value.getTime() / dayMs + 25569) + '</v></c>'
  if (typeof value === 'number') return cell + '><v>' + value + '</v></c>'
  return cell + ' t="inlineStr"><is><t xml:space="preserve">' + escapeXml(value) + '</t></is></c>'
}

function worksheet({ columns, rows }: Worksheet) {
  const end = columnName(columns.length - 1)
  const range = 'A1:' + end + (rows.length + 1)
  const header = columns.map(([title], index) => renderCell(title, columnName(index) + '1', 1)).join('')
  const detail = rows.map((row, index) => {
    const number = index + 2
    const cells = columns.map(([, , format], column) => renderCell(row[column], columnName(column) + number, formats[format ?? ''] ?? 0))
    return '<row r="' + number + '">' + cells.join('') + '</row>'
  }).join('')
  const widths = columns.map(([, width], index) => '<col min="' + (index + 1) + '" max="' + (index + 1) + '" width="' + width + '" customWidth="1"/>').join('')
  return xml + '<worksheet xmlns="' + schema + '">' +
    '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="' + range + '"/>' +
    '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '<selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="16"/><cols>' + widths + '</cols>' +
    '<sheetData><row r="1" ht="27" customHeight="1">' + header + '</row>' + detail + '</sheetData><autoFilter ref="' + range + '"/>' +
    '<printOptions horizontalCentered="1"/><pageMargins left="0.28" right="0.28" top="0.42" bottom="0.42" header="0.18" footer="0.18"/>' +
    '<pageSetup paperSize="9" orientation="' + (columns.length > 8 ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="0"/></worksheet>'
}

const styles = xml + '<styleSheet xmlns="' + schema + '">' +
  '<numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="yyyy-mm-dd hh:mm:ss"/><numFmt numFmtId="166" formatCode="0.##"/></numFmts>' +
  '<fonts count="2"><font><sz val="10"/><color rgb="FF29231F"/><name val="Microsoft YaHei"/></font>' +
  '<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Microsoft YaHei"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
  '<fill><patternFill patternType="solid"><fgColor rgb="FF33241F"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="5">' + [0, 0, 164, 165, 166].map((number, index) =>
    '<xf numFmtId="' + number + '" fontId="' + (index === 1 ? 1 : 0) +
    '" fillId="' + (index === 1 ? 2 : 0) + '" borderId="0" xfId="0" applyAlignment="1"' +
    (number ? ' applyNumberFormat="1"' : '') + (index === 1 ? ' applyFont="1" applyFill="1"' : '') +
    '><alignment vertical="center" wrapText="1"/></xf>').join('') +
  '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

export function packWorkbook(sheets: Worksheet[]) {
  const parts: Record<string, Uint8Array> = {}
  function add(path: string, value: string) { parts[path] = strToU8(value) }
  const filenames = sheets.map((_, index) => 'worksheets/sheet' + (index + 1) + '.xml')
  const relationship = (id: number, type: string, path: string) => '<Relationship Id="rId' + id + '" Type="' + office + '/' + type + '" Target="' + path + '"/>'
  const override = (path: string, type: string) => '<Override PartName="/xl/' + path + '" ContentType="' + typeRoot + type + '+xml"/>'
  add('[Content_Types].xml', xml + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    override('workbook.xml', 'sheet.main') + override('styles.xml', 'styles') + filenames.map((name) => override(name, 'worksheet')).join('') + '</Types>')
  add('_rels/.rels', xml + '<Relationships xmlns="' + relations + '">' + relationship(1, 'officeDocument', 'xl/workbook.xml') + '</Relationships>')
  add('xl/_rels/workbook.xml.rels', xml + '<Relationships xmlns="' + relations + '">' +
    filenames.map((name, index) => relationship(index + 1, 'worksheet', name)).join('') + relationship(sheets.length + 1, 'styles', 'styles.xml') + '</Relationships>')
  add('xl/workbook.xml', xml + '<workbook xmlns="' + schema + '" xmlns:r="' + office + '"><sheets>' +
    sheets.map(({ title }, index) => '<sheet name="' + escapeXml(title) + '" sheetId="' + (index + 1) + '" r:id="rId' + (index + 1) + '"/>').join('') +
    '</sheets><definedNames>' + sheets.map(({ title }, index) => '<definedName name="_xlnm.Print_Titles" localSheetId="' + index + '">' +
      escapeXml("'" + title.replaceAll("'", "''") + "'!$1:$1") + '</definedName>').join('') + '</definedNames></workbook>')
  add('xl/styles.xml', styles)
  for (const [index, sheet] of sheets.entries()) add('xl/' + filenames[index], worksheet(sheet))
  return zipSync(parts)
}
