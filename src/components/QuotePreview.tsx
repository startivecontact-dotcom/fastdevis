import { useEffect, useRef, useState } from 'react'
import { addDays, formatDate, formatEUR, formatNumber } from '../lib/format'
import { legalLine, VAT_EXEMPT_MENTION } from '../lib/pdf'
import { computeTotals } from '../lib/totals'
import type { Company, Quote } from '../types'

const PAGE_W = 794 // A4 @ 96dpi
const PAGE_MIN_H = 1123

/** Faithful HTML rendering of the PDF, scaled to fit its container. */
export function QuotePreview({ quote, company }: { quote: Quote; company: Company }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)
  const [height, setHeight] = useState(PAGE_MIN_H)

  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      setScale(Math.min(1, el.clientWidth / PAGE_W))
      if (pageRef.current) setHeight(pageRef.current.offsetHeight)
    })
    ro.observe(el)
    if (pageRef.current) ro.observe(pageRef.current)
    return () => ro.disconnect()
  }, [])

  const t = computeTotals(quote, company)
  const showVat = !company.vatExempt
  const c = quote.client
  const brand = company.color

  return (
    <div ref={wrapRef} className="w-full overflow-hidden" style={{ height: height * scale }}>
      <div
        ref={pageRef}
        className="origin-top-left overflow-hidden bg-white text-[13px] text-slate-900 shadow-lift ring-1 ring-slate-200"
        style={{ width: PAGE_W, minHeight: PAGE_MIN_H, transform: `scale(${scale})`, fontFamily: 'Helvetica, Arial, sans-serif' }}
      >
        <div style={{ height: 11, background: brand }} />
        <div className="flex flex-col px-[60px] pt-12 pb-10" style={{ minHeight: PAGE_MIN_H - 11 }}>
          {/* header */}
          <div className="flex justify-between gap-8">
            <div>
              {company.logo && <img src={company.logo} alt="" className="mb-3 max-h-[83px] max-w-[144px] object-contain" />}
              <p className="text-[18px] font-bold">{company.name}</p>
              <div className="mt-1.5 space-y-0.5 text-[11.5px] text-slate-500">
                {[company.trade, company.address, [company.zip, company.city].filter(Boolean).join(' '), company.phone, company.email, company.website]
                  .filter(Boolean)
                  .map((l, i) => (
                    <p key={i}>{l}</p>
                  ))}
              </div>
            </div>
            <div className="text-right">
              <p className="text-[36px] leading-none font-bold" style={{ color: brand }}>
                DEVIS
              </p>
              <p className="mt-3 text-[12px] font-bold">N° {quote.number}</p>
              <p className="mt-1 text-[12px] text-slate-500">Date : {formatDate(quote.date)}</p>
              <p className="text-[12px] text-slate-500">Valable jusqu'au : {formatDate(addDays(quote.date, quote.validityDays))}</p>
            </div>
          </div>

          {/* client */}
          <div className="mt-6 flex justify-end">
            <div className="w-[310px] rounded-[10px] px-5 py-4" style={{ background: `color-mix(in srgb, ${brand} 7%, white)` }}>
              <p className="text-[10px] font-bold tracking-wide" style={{ color: brand }}>
                CLIENT
              </p>
              <p className="mt-1 text-[14px] font-bold">{c.name || <span className="text-slate-300">Nom du client</span>}</p>
              <div className="mt-1 space-y-0.5 text-[11.5px] text-slate-500">
                {[c.address, [c.zip, c.city].filter(Boolean).join(' '), c.phone, c.email].filter(Boolean).map((l, i) => (
                  <p key={i}>{l}</p>
                ))}
              </div>
            </div>
          </div>

          {quote.title && (
            <div className="mt-8">
              <p className="text-[10.5px] font-bold text-slate-500">OBJET</p>
              <p className="mt-1 text-[15px]">{quote.title}</p>
            </div>
          )}

          {/* table */}
          <table className="mt-5 w-full border-collapse text-[12px]">
            <thead>
              <tr className="text-white" style={{ background: brand }}>
                <th className="px-3 py-2.5 text-left text-[10.5px] font-bold">Désignation</th>
                <th className="w-[52px] px-3 py-2.5 text-right text-[10.5px] font-bold">Qté</th>
                <th className="w-[60px] px-3 py-2.5 text-center text-[10.5px] font-bold">Unité</th>
                <th className="w-[94px] px-3 py-2.5 text-right text-[10.5px] font-bold">PU HT</th>
                {showVat && <th className="w-[60px] px-3 py-2.5 text-right text-[10.5px] font-bold">TVA</th>}
                <th className="w-[100px] px-3 py-2.5 text-right text-[10.5px] font-bold">Total HT</th>
              </tr>
            </thead>
            <tbody>
              {quote.lines.length === 0 && (
                <tr>
                  <td colSpan={showVat ? 6 : 5} className="border-b border-slate-200 px-3 py-6 text-center text-slate-300">
                    Les lignes de votre devis apparaîtront ici
                  </td>
                </tr>
              )}
              {quote.lines.map((l) => (
                <tr key={l.id} className="border-b border-slate-200 align-top">
                  <td className="px-3 py-3">
                    {l.description || <span className="text-slate-300">Désignation</span>}
                    {l.details && <p className="mt-0.5 text-[11px] text-slate-500">{l.details}</p>}
                  </td>
                  <td className="px-3 py-3 text-right">{formatNumber(l.quantity)}</td>
                  <td className="px-3 py-3 text-center">{l.unit}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">{formatEUR(l.unitPrice)}</td>
                  {showVat && <td className="px-3 py-3 text-right">{formatNumber(l.vatRate)} %</td>}
                  <td className="px-3 py-3 text-right font-bold whitespace-nowrap">{formatEUR(l.quantity * l.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* bottom */}
          <div className="mt-6 flex justify-between gap-10">
            <div className="flex-1 space-y-4 text-[11px]">
              {quote.notes && <Section label="Notes" brand={brand} text={quote.notes} />}
              {company.paymentTerms && <Section label="Conditions de paiement" brand={brand} text={company.paymentTerms} />}
              {company.iban && <Section label="Coordonnées bancaires" brand={brand} text={`IBAN ${company.iban}${company.bic ? ` · BIC ${company.bic}` : ''}`} />}
              {company.insurance && <Section label="Assurance professionnelle" brand={brand} text={company.insurance} />}
            </div>
            <div className="w-[295px] shrink-0">
              <div className="space-y-2 px-3 text-[12px]">
                <Row label="Total HT" value={formatEUR(t.subtotal)} />
                {t.discount > 0 && (
                  <>
                    <Row label={`Remise ${formatNumber(quote.discountPercent)} %`} value={`- ${formatEUR(t.discount)}`} />
                    <Row label="Total HT après remise" value={formatEUR(t.totalHT)} />
                  </>
                )}
                {showVat && t.vat.map((v) => <Row key={v.rate} label={`TVA ${formatNumber(v.rate)} %`} value={formatEUR(v.amount)} />)}
              </div>
              <div className="mt-3 flex items-center justify-between rounded-[8px] px-4 py-3 text-[15px] font-bold text-white" style={{ background: brand }}>
                <span>{showVat ? 'Total TTC' : 'Total net'}</span>
                <span>{formatEUR(showVat ? t.totalTTC : t.totalHT)}</span>
              </div>
              {!showVat && <p className="mt-1.5 text-right text-[10px] text-slate-500 italic">{VAT_EXEMPT_MENTION}</p>}
              {t.deposit > 0 && (
                <div className="mt-2 flex justify-between px-3 text-[11.5px]">
                  <span>Acompte à la signature ({formatNumber(quote.depositPercent)} %)</span>
                  <span className="font-bold">{formatEUR(t.deposit)}</span>
                </div>
              )}
              <div className="mt-6 h-[121px] rounded-[8px] border border-slate-200 p-4">
                <p className="text-[12px] font-bold">Bon pour accord</p>
                <p className="mt-0.5 text-[9.5px] text-slate-500">Date, signature et mention « Bon pour accord »</p>
              </div>
            </div>
          </div>

          <div className="mt-auto border-t border-slate-200 pt-3 text-[9.5px] text-slate-500">
            <div className="flex justify-between gap-4">
              <span>{[legalLine(company), company.footerNote].filter(Boolean).join(' — ')}</span>
              <span>1 / 1</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-slate-500">{label}</span>
      <span>{value}</span>
    </div>
  )
}

function Section({ label, text, brand }: { label: string; text: string; brand: string }) {
  return (
    <div>
      <p className="text-[10px] font-bold" style={{ color: brand }}>
        {label.toUpperCase()}
      </p>
      <p className="mt-1 whitespace-pre-line text-slate-500">{text}</p>
    </div>
  )
}
