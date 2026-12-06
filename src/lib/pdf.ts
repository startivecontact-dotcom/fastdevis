import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Company, Quote } from '../types'
import { addDays, formatDate, formatEUR, formatNumber, pdfSafe } from './format'
import { computeTotals } from './totals'

type RGB = [number, number, number]

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
const tint = ([r, g, b]: RGB, amount: number): RGB => [
  Math.round(r + (255 - r) * amount),
  Math.round(g + (255 - g) * amount),
  Math.round(b + (255 - b) * amount),
]

const INK: RGB = [15, 23, 42]
const MUTED: RGB = [100, 116, 139]
const LINE: RGB = [226, 232, 240]

export const VAT_EXEMPT_MENTION = 'TVA non applicable, art. 293 B du CGI'

export function legalLine(c: Company) {
  return [
    c.name,
    c.legalForm,
    c.siret && `SIRET ${c.siret}`,
    !c.vatExempt && c.vatNumber && `TVA ${c.vatNumber}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function buildQuotePdf(quote: Quote, company: Company): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 16
  const brand = hexToRgb(company.color || '#4F46E5')
  const t = computeTotals(quote, company)
  const eur = (n: number) => pdfSafe(formatEUR(n))

  doc.setProperties({ title: `Devis ${quote.number}`, author: company.name, creator: 'FastDevis' })

  // top accent band
  doc.setFillColor(...brand)
  doc.rect(0, 0, W, 3, 'F')

  // ---- header: logo + company ----
  let y = 16
  let textX = M
  if (company.logo) {
    try {
      const props = doc.getImageProperties(company.logo)
      const maxW = 38
      const maxH = 22
      const ratio = Math.min(maxW / props.width, maxH / props.height)
      const w = props.width * ratio
      const h = props.height * ratio
      doc.addImage(company.logo, props.fileType || 'PNG', M, y - 4, w, h)
      y += h + 2
    } catch {
      /* unsupported image: skip */
    }
  }
  doc.setTextColor(...INK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.text(pdfSafe(company.name || 'Mon entreprise'), textX, y + 2)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...MUTED)
  const companyLines = [
    company.trade,
    company.address,
    [company.zip, company.city].filter(Boolean).join(' '),
    company.phone,
    company.email,
    company.website,
  ].filter(Boolean) as string[]
  companyLines.forEach((l, i) => doc.text(pdfSafe(l), textX, y + 7 + i * 4))
  const headerBottom = y + 7 + companyLines.length * 4

  // ---- header right: DEVIS ----
  doc.setTextColor(...brand)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(26)
  doc.text('DEVIS', W - M, 22, { align: 'right' })
  doc.setFontSize(9)
  doc.setTextColor(...INK)
  doc.text(`N° ${quote.number}`, W - M, 29, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...MUTED)
  doc.text(pdfSafe(`Date : ${formatDate(quote.date)}`), W - M, 34, { align: 'right' })
  doc.text(pdfSafe(`Valable jusqu'au : ${formatDate(addDays(quote.date, quote.validityDays))}`), W - M, 38.5, {
    align: 'right',
  })

  // ---- client box ----
  const boxY = Math.max(headerBottom + 6, 48)
  const boxW = 82
  const boxX = W - M - boxW
  const c = quote.client
  const clientLines = [
    c.address,
    [c.zip, c.city].filter(Boolean).join(' '),
    c.phone,
    c.email,
  ].filter(Boolean) as string[]
  const boxH = 14 + clientLines.length * 4.3
  doc.setFillColor(...tint(brand, 0.93))
  doc.roundedRect(boxX, boxY, boxW, boxH, 2.5, 2.5, 'F')
  doc.setFontSize(7.5)
  doc.setTextColor(...brand)
  doc.setFont('helvetica', 'bold')
  doc.text('CLIENT', boxX + 5, boxY + 6)
  doc.setTextColor(...INK)
  doc.setFontSize(10.5)
  doc.text(pdfSafe(c.name || 'Client'), boxX + 5, boxY + 11.5)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...MUTED)
  clientLines.forEach((l, i) => doc.text(pdfSafe(l), boxX + 5, boxY + 16.5 + i * 4.3))

  // ---- title ----
  y = boxY + boxH + 10
  if (quote.title) {
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.setFont('helvetica', 'bold')
    doc.text('OBJET', M, y)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(11)
    doc.setTextColor(...INK)
    const titleLines = doc.splitTextToSize(pdfSafe(quote.title), W - 2 * M)
    doc.text(titleLines, M, y + 5.5)
    y += 5.5 + titleLines.length * 5 + 3
  }

  // ---- lines table ----
  const showVat = !company.vatExempt
  const head = ['Désignation', 'Qté', 'Unité', 'PU HT', ...(showVat ? ['TVA'] : []), 'Total HT']
  const body = quote.lines.map((l) => [
    { content: pdfSafe(l.description + (l.details ? `\n${l.details}` : '')) },
    pdfSafe(formatNumber(l.quantity)),
    l.unit,
    eur(l.unitPrice),
    ...(showVat ? [`${formatNumber(l.vatRate)} %`] : []),
    eur(l.quantity * l.unitPrice),
  ])

  autoTable(doc, {
    startY: y,
    head: [head],
    body: body.length ? body : [[{ content: 'Aucune ligne', colSpan: head.length }]],
    margin: { left: M, right: M, bottom: 24 },
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 9, textColor: INK, cellPadding: { top: 3.2, bottom: 3.2, left: 3, right: 3 }, valign: 'top' },
    headStyles: { fillColor: brand, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'right', cellWidth: 14 },
      2: { halign: 'center', cellWidth: 16 },
      3: { halign: 'right', cellWidth: 25 },
      ...(showVat ? { 4: { halign: 'right', cellWidth: 16 }, 5: { halign: 'right', cellWidth: 27, fontStyle: 'bold' } } : { 4: { halign: 'right', cellWidth: 27, fontStyle: 'bold' } }),
    },
    didParseCell: (data) => {
      if (data.section === 'head' && data.column.index > 0) data.cell.styles.halign = data.column.index === 2 ? 'center' : 'right'
    },
    willDrawCell: (data) => {
      if (data.section === 'body') {
        doc.setDrawColor(...LINE)
        doc.setLineWidth(0.2)
        doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height)
      }
    },
  })

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6

  // ---- totals ----
  const rows: [string, string, boolean?][] = [['Total HT', eur(t.subtotal)]]
  if (t.discount > 0) {
    rows.push([pdfSafe(`Remise ${formatNumber(quote.discountPercent)} %`), `- ${eur(t.discount)}`])
    rows.push(['Total HT après remise', eur(t.totalHT)])
  }
  if (showVat) for (const v of t.vat) rows.push([pdfSafe(`TVA ${formatNumber(v.rate)} %`), eur(v.amount)])
  const totalsH = rows.length * 6 + 14
  if (y + totalsH > 297 - 30) {
    doc.addPage()
    y = 20
  }
  const tw = 78
  const tx = W - M - tw
  doc.setFontSize(9)
  rows.forEach(([label, value], i) => {
    doc.setTextColor(...MUTED)
    doc.setFont('helvetica', 'normal')
    doc.text(label, tx + 3, y + i * 6)
    doc.setTextColor(...INK)
    doc.text(value, W - M - 3, y + i * 6, { align: 'right' })
  })
  let ty = y + rows.length * 6 - 2
  doc.setFillColor(...brand)
  doc.roundedRect(tx, ty, tw, 11, 2, 2, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(showVat ? 'Total TTC' : 'Total net', tx + 4, ty + 7.2)
  doc.text(eur(showVat ? t.totalTTC : t.totalHT), W - M - 4, ty + 7.2, { align: 'right' })
  ty += 11
  if (!showVat) {
    doc.setFont('helvetica', 'italic')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(VAT_EXEMPT_MENTION, W - M, ty + 4.5, { align: 'right' })
    ty += 4
  }
  if (t.deposit > 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...INK)
    doc.text(pdfSafe(`Acompte à la signature (${formatNumber(quote.depositPercent)} %)`), tx + 3, ty + 6)
    doc.setFont('helvetica', 'bold')
    doc.text(eur(t.deposit), W - M - 3, ty + 6, { align: 'right' })
    ty += 6
  }

  // ---- conditions (left column, beside totals) ----
  const leftW = tx - M - 8
  let ly = y + 1
  const section = (label: string, text: string) => {
    if (!text.trim()) return
    const lines = doc.splitTextToSize(pdfSafe(text), leftW)
    if (ly + 6 + lines.length * 3.8 > 297 - 26) {
      doc.addPage()
      ly = 20
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...brand)
    doc.text(label.toUpperCase(), M, ly)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...MUTED)
    doc.text(lines, M, ly + 4.2)
    ly += 4.2 + lines.length * 3.8 + 4
  }
  section('Notes', quote.notes)
  section('Conditions de paiement', company.paymentTerms)
  if (company.iban) section('Coordonnées bancaires', `IBAN ${company.iban}${company.bic ? ` · BIC ${company.bic}` : ''}`)
  if (company.insurance) section('Assurance professionnelle', company.insurance)

  // ---- signature ----
  let sy = Math.max(ly, ty + 8) + 2
  if (sy + 34 > 297 - 24) {
    doc.addPage()
    sy = 20
  }
  doc.setDrawColor(...LINE)
  doc.setLineWidth(0.3)
  doc.roundedRect(W - M - tw, sy, tw, 32, 2, 2, 'S')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(...INK)
  doc.text('Bon pour accord', W - M - tw + 4, sy + 6)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(...MUTED)
  doc.text(pdfSafe('Date, signature et mention « Bon pour accord »'), W - M - tw + 4, sy + 10)
  doc.setFontSize(7.5)
  doc.text(
    doc.splitTextToSize(
      pdfSafe(`Devis gratuit, valable ${quote.validityDays} jours. En cas d'acceptation, merci de retourner ce devis daté et signé.`),
      leftW,
    ),
    M,
    sy + 6,
  )

  // ---- footer on every page ----
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setDrawColor(...LINE)
    doc.setLineWidth(0.2)
    doc.line(M, 297 - 16, W - M, 297 - 16)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...MUTED)
    const footer = [legalLine(company), company.footerNote].filter(Boolean).join(' — ')
    doc.text(doc.splitTextToSize(pdfSafe(footer), W - 2 * M - 20), M, 297 - 11.5)
    doc.text(`${p} / ${pages}`, W - M, 297 - 11.5, { align: 'right' })
  }
  return doc
}

export function quoteFileName(quote: Quote) {
  const client = quote.client.name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w]+/g, '-')
    .replace(/^-|-$/g, '')
  return `Devis-${quote.number}${client ? `-${client}` : ''}.pdf`
}
