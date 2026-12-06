import { useSyncExternalStore } from 'react'
import type { CatalogItem, Company, Quote } from '../types'
import { round2, todayISO, uid } from './format'

/** Local-first persistence: everything lives in the browser (localStorage). */

export interface AppState {
  company: Company | null
  quotes: Quote[]
  catalog: CatalogItem[]
  counter: Record<string, number> // per-year numbering
}

const KEY = 'fastdevis:v1'

export const DEFAULT_COMPANY: Company = {
  name: '',
  owner: '',
  trade: '',
  address: '',
  zip: '',
  city: '',
  phone: '',
  email: '',
  website: '',
  siret: '',
  legalForm: 'Entreprise individuelle',
  vatNumber: '',
  logo: null,
  color: '#4F46E5',
  vatExempt: false,
  defaultVat: 20,
  pricesSpokenAs: 'HT',
  validityDays: 30,
  depositPercent: 30,
  paymentTerms: 'Paiement à réception de facture, par virement ou chèque.',
  iban: '',
  bic: '',
  insurance: '',
  footerNote: '',
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as AppState
      return {
        company: parsed.company ? { ...DEFAULT_COMPANY, ...parsed.company } : null,
        quotes: parsed.quotes ?? [],
        catalog: parsed.catalog ?? [],
        counter: parsed.counter ?? {},
      }
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return { company: null, quotes: [], catalog: [], counter: {} }
}

let state: AppState = load()
const listeners = new Set<() => void>()

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch (e) {
    console.error('Stockage plein', e)
    alert("Le stockage du navigateur est plein. Essayez d'utiliser un logo plus léger.")
  }
}

function set(updater: (s: AppState) => AppState) {
  state = updater(state)
  persist()
  listeners.forEach((l) => l())
}

window.addEventListener('storage', (e) => {
  if (e.key === KEY) {
    state = load()
    listeners.forEach((l) => l())
  }
})

export function useApp(): AppState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

export const getState = () => state

// ---------- actions ----------
export const actions = {
  saveCompany(company: Company) {
    set((s) => ({ ...s, company }))
  },

  createQuote(): Quote {
    const company = state.company ?? DEFAULT_COMPANY
    const year = new Date().getFullYear().toString()
    const next = (state.counter[year] ?? 0) + 1
    const quote: Quote = {
      id: uid(),
      number: `DEV-${year}-${String(next).padStart(4, '0')}`,
      title: '',
      date: todayISO(),
      validityDays: company.validityDays,
      client: { name: '', address: '', zip: '', city: '', email: '', phone: '' },
      lines: [],
      notes: '',
      discountPercent: 0,
      depositPercent: company.depositPercent,
      status: 'draft',
      transcript: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }
    set((s) => ({ ...s, quotes: [quote, ...s.quotes], counter: { ...s.counter, [year]: next } }))
    return quote
  },

  updateQuote(id: string, patch: Partial<Quote>) {
    set((s) => ({
      ...s,
      quotes: s.quotes.map((q) => (q.id === id ? { ...q, ...patch, updatedAt: Date.now() } : q)),
    }))
  },

  duplicateQuote(id: string): Quote | null {
    const src = state.quotes.find((q) => q.id === id)
    if (!src) return null
    const fresh = actions.createQuote()
    const copy: Partial<Quote> = {
      title: src.title,
      client: { ...src.client },
      lines: src.lines.map((l) => ({ ...l, id: uid() })),
      notes: src.notes,
      discountPercent: src.discountPercent,
      depositPercent: src.depositPercent,
    }
    actions.updateQuote(fresh.id, copy)
    return { ...fresh, ...copy } as Quote
  },

  deleteQuote(id: string) {
    set((s) => ({ ...s, quotes: s.quotes.filter((q) => q.id !== id) }))
  },

  /** Remember priced lines so future dictations can reuse the price. */
  learnFromQuote(quote: Quote) {
    set((s) => {
      const catalog = [...s.catalog]
      for (const l of quote.lines) {
        if (!l.description.trim() || l.unitPrice <= 0) continue
        const key = l.description.trim().toLowerCase()
        const existing = catalog.find((c) => c.description.toLowerCase() === key)
        if (existing) {
          existing.unitPrice = round2(l.unitPrice)
          existing.unit = l.unit
          existing.vatRate = l.vatRate
          existing.uses += 1
        } else {
          catalog.push({
            id: uid(),
            description: l.description.trim(),
            unit: l.unit,
            unitPrice: round2(l.unitPrice),
            vatRate: l.vatRate,
            uses: 1,
          })
        }
      }
      catalog.sort((a, b) => b.uses - a.uses)
      return { ...s, catalog: catalog.slice(0, 300) }
    })
  },

  saveCatalog(catalog: CatalogItem[]) {
    set((s) => ({ ...s, catalog }))
  },

  importAll(data: AppState) {
    set(() => ({
      company: data.company ? { ...DEFAULT_COMPANY, ...data.company } : null,
      quotes: data.quotes ?? [],
      catalog: data.catalog ?? [],
      counter: data.counter ?? {},
    }))
  },

  resetAll() {
    set(() => ({ company: null, quotes: [], catalog: [], counter: {} }))
  },
}
