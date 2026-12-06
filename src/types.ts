export type Unit = 'u' | 'h' | 'forfait' | 'm²' | 'ml' | 'm' | 'jour' | 'kg' | 'lot'

export const UNITS: { value: Unit; label: string }[] = [
  { value: 'u', label: 'Unité' },
  { value: 'h', label: 'Heure' },
  { value: 'forfait', label: 'Forfait' },
  { value: 'm²', label: 'm²' },
  { value: 'ml', label: 'Mètre linéaire' },
  { value: 'm', label: 'Mètre' },
  { value: 'jour', label: 'Jour' },
  { value: 'kg', label: 'Kg' },
  { value: 'lot', label: 'Lot' },
]

export interface Company {
  name: string
  owner: string
  trade: string
  address: string
  zip: string
  city: string
  phone: string
  email: string
  website: string
  siret: string
  legalForm: string
  vatNumber: string
  logo: string | null
  color: string
  vatExempt: boolean
  defaultVat: number
  pricesSpokenAs: 'HT' | 'TTC'
  validityDays: number
  depositPercent: number
  paymentTerms: string
  iban: string
  bic: string
  insurance: string
  footerNote: string
}

export interface Client {
  name: string
  address: string
  zip: string
  city: string
  email: string
  phone: string
}

export interface QuoteLine {
  id: string
  description: string
  details: string
  quantity: number
  unit: Unit
  unitPrice: number // HT
  vatRate: number
}

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'refused'

export const STATUS_META: Record<QuoteStatus, { label: string; className: string; dot: string }> = {
  draft: { label: 'Brouillon', className: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
  sent: { label: 'Envoyé', className: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
  accepted: { label: 'Accepté', className: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  refused: { label: 'Refusé', className: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' },
}

export interface Quote {
  id: string
  number: string
  title: string
  date: string // ISO yyyy-mm-dd
  validityDays: number
  client: Client
  lines: QuoteLine[]
  notes: string
  discountPercent: number
  depositPercent: number
  status: QuoteStatus
  transcript: string
  createdAt: number
  updatedAt: number
}

export interface CatalogItem {
  id: string
  description: string
  unit: Unit
  unitPrice: number
  vatRate: number
  uses: number
}

/** Result of turning a dictation into structured data. */
export interface ParsedQuote {
  client: Partial<Client>
  title: string
  lines: Omit<QuoteLine, 'id'>[]
  notes: string
  source: 'ai' | 'local'
}
