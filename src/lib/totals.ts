import type { Company, Quote } from '../types'
import { round2 } from './format'

export interface Totals {
  subtotal: number // HT before discount
  discount: number
  totalHT: number
  vat: { rate: number; base: number; amount: number }[]
  totalVAT: number
  totalTTC: number
  deposit: number
}

export function computeTotals(quote: Pick<Quote, 'lines' | 'discountPercent' | 'depositPercent'>, company: Pick<Company, 'vatExempt'>): Totals {
  const subtotal = round2(quote.lines.reduce((s, l) => s + l.quantity * l.unitPrice, 0))
  const ratio = 1 - Math.min(Math.max(quote.discountPercent || 0, 0), 100) / 100
  const discount = round2(subtotal * (1 - ratio))
  const totalHT = round2(subtotal - discount)
  const byRate = new Map<number, number>()
  if (!company.vatExempt) {
    for (const l of quote.lines) {
      const base = l.quantity * l.unitPrice * ratio
      byRate.set(l.vatRate, (byRate.get(l.vatRate) ?? 0) + base)
    }
  }
  const vat = [...byRate.entries()]
    .filter(([, base]) => base !== 0)
    .sort(([a], [b]) => b - a)
    .map(([rate, base]) => ({ rate, base: round2(base), amount: round2((base * rate) / 100) }))
  const totalVAT = round2(vat.reduce((s, v) => s + v.amount, 0))
  const totalTTC = round2(totalHT + totalVAT)
  const deposit = round2((totalTTC * (quote.depositPercent || 0)) / 100)
  return { subtotal, discount, totalHT, vat, totalVAT, totalTTC, deposit }
}
