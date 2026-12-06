import type { CatalogItem, Company, ParsedQuote, QuoteLine, Unit } from '../types'
import { round2 } from './format'
import { parseLocally, type LocalLine } from './parser'

interface RawResult {
  client: ParsedQuote['client']
  title: string
  lines: LocalLine[]
  notes: string
}

const VALID_UNITS: Unit[] = ['u', 'h', 'forfait', 'm²', 'ml', 'm', 'jour', 'kg', 'lot']

function finalize(raw: RawResult, company: Company, source: ParsedQuote['source']): ParsedQuote {
  const lines: Omit<QuoteLine, 'id'>[] = raw.lines.map((l) => {
    const vatRate = company.vatExempt ? 0 : (l.vatRate ?? company.defaultVat)
    const basis = l.priceBasis === 'unknown' ? company.pricesSpokenAs : l.priceBasis
    const unitPrice = basis === 'TTC' && !company.vatExempt ? l.unitPrice / (1 + vatRate / 100) : l.unitPrice
    return {
      description: l.description,
      details: l.details ?? '',
      quantity: l.quantity > 0 ? l.quantity : 1,
      unit: VALID_UNITS.includes(l.unit) ? l.unit : 'u',
      unitPrice: round2(unitPrice),
      vatRate,
    }
  })
  const client = Object.fromEntries(Object.entries(raw.client ?? {}).filter(([, v]) => typeof v === 'string' && v.trim()))
  return { client, title: raw.title, lines, notes: raw.notes ?? '', source }
}

/**
 * Turns a dictation into quote data: Claude when the server has an API key,
 * otherwise (or on any failure) the offline parser.
 */
export async function analyzeDictation(transcript: string, company: Company, catalog: CatalogItem[]): Promise<ParsedQuote> {
  try {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 45000)
    const res = await fetch('/api/parse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        transcript,
        context: {
          trade: company.trade,
          catalog: catalog.slice(0, 60).map((c) => ({ description: c.description, unit: c.unit, unitPrice: c.unitPrice })),
        },
      }),
    })
    clearTimeout(timer)
    if (res.ok) {
      const data = (await res.json()) as RawResult
      if (Array.isArray(data.lines)) return finalize(data, company, 'ai')
    }
  } catch {
    /* offline or no server: local fallback */
  }
  return finalize(parseLocally(transcript, catalog), company, 'local')
}
