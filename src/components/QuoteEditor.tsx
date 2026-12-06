import {
  ArrowLeft,
  ChevronDown,
  Download,
  Eye,
  GripVertical,
  Mail,
  Mic,
  PencilLine,
  Plus,
  Send,
  Share2,
  Sparkles,
  Trash2,
  User,
  X,
  BookOpen,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { analyzeDictation } from '../lib/ai'
import { formatEUR, formatNumber, uid } from '../lib/format'
import { buildQuotePdf, quoteFileName } from '../lib/pdf'
import { navigate } from '../lib/router'
import { actions, useApp } from '../lib/store'
import { computeTotals } from '../lib/totals'
import { STATUS_META, UNITS, type Company, type ParsedQuote, type Quote, type QuoteLine, type QuoteStatus } from '../types'
import { QuotePreview } from './QuotePreview'
import { Button, Card, Field, Input, Textarea, cx, toast } from './ui'
import { VoicePanel } from './VoicePanel'

const VAT_RATES = [20, 10, 5.5, 2.1, 0]

function NumberInput({ value, onChange, className, ...rest }: { value: number; onChange: (n: number) => void; className?: string; placeholder?: string; 'aria-label'?: string }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      {...rest}
      inputMode="decimal"
      value={draft ?? (value === 0 ? '' : String(value).replace('.', ','))}
      placeholder={rest.placeholder ?? '0'}
      onFocus={(e) => {
        setDraft(value === 0 ? '' : String(value).replace('.', ','))
        e.target.select()
      }}
      onChange={(e) => {
        setDraft(e.target.value)
        const n = parseFloat(e.target.value.replace(/\s/g, '').replace(',', '.'))
        onChange(Number.isFinite(n) ? n : 0)
      }}
      onBlur={() => setDraft(null)}
      className={cx('h-10 w-full rounded-lg bg-white px-2.5 text-right text-[15px] tabular-nums ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500 focus:outline-none sm:text-sm', className)}
    />
  )
}

function LineRow({
  line,
  company,
  onChange,
  onDelete,
  index,
}: {
  line: QuoteLine
  company: Company
  onChange: (l: QuoteLine) => void
  onDelete: () => void
  index: number
}) {
  const [showDetails, setShowDetails] = useState(!!line.details)
  const set = <K extends keyof QuoteLine>(k: K, v: QuoteLine[K]) => onChange({ ...line, [k]: v })
  return (
    <div className="group animate-fade-up rounded-2xl bg-white p-3 ring-1 ring-slate-200/80 transition hover:ring-slate-300 sm:p-4" style={{ animationDelay: `${index * 40}ms` }}>
      <div className="flex items-start gap-2">
        <GripVertical className="mt-2.5 hidden h-4 w-4 shrink-0 text-slate-300 sm:block" />
        <div className="min-w-0 flex-1">
          <input
            value={line.description}
            onChange={(e) => set('description', e.target.value)}
            placeholder="Désignation de la prestation"
            className="h-10 w-full rounded-lg bg-transparent px-2 text-[15px] font-medium text-slate-900 placeholder:text-slate-400 hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
          />
          {showDetails ? (
            <textarea
              value={line.details}
              onChange={(e) => set('details', e.target.value)}
              placeholder="Détails (marque, référence, dimensions…)"
              rows={1}
              className="mt-1 w-full resize-none rounded-lg bg-transparent px-2 py-1.5 text-sm text-slate-600 placeholder:text-slate-400 hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none"
            />
          ) : (
            <button onClick={() => setShowDetails(true)} className="px-2 text-xs font-medium text-slate-400 hover:text-brand-600 cursor-pointer">
              + Ajouter un détail
            </button>
          )}
        </div>
        <button onClick={onDelete} className="rounded-lg p-2 text-slate-300 transition hover:bg-rose-50 hover:text-rose-600 cursor-pointer" aria-label="Supprimer la ligne">
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className={cx('mt-3 grid items-end gap-2 sm:pl-6', company.vatExempt ? 'grid-cols-[1fr_1.2fr_1.5fr]' : 'grid-cols-[1fr_1.2fr_1.5fr_1fr]')}>
        <label>
          <span className="mb-1 block px-1 text-[11px] font-medium text-slate-400">Qté</span>
          <NumberInput value={line.quantity} onChange={(n) => set('quantity', n)} aria-label="Quantité" />
        </label>
        <label>
          <span className="mb-1 block px-1 text-[11px] font-medium text-slate-400">Unité</span>
          <select
            value={line.unit}
            onChange={(e) => set('unit', e.target.value as QuoteLine['unit'])}
            className="h-10 w-full rounded-lg bg-white px-2 text-[15px] ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500 focus:outline-none sm:text-sm"
          >
            {UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.value === u.label ? u.value : `${u.value} · ${u.label}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="mb-1 block px-1 text-[11px] font-medium text-slate-400">Prix unitaire HT</span>
          <div className="relative">
            <NumberInput value={line.unitPrice} onChange={(n) => set('unitPrice', n)} className="pr-7" aria-label="Prix unitaire HT" />
            <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-slate-400">€</span>
          </div>
        </label>
        {!company.vatExempt && (
          <label>
            <span className="mb-1 block px-1 text-[11px] font-medium text-slate-400">TVA</span>
            <select
              value={line.vatRate}
              onChange={(e) => set('vatRate', Number(e.target.value))}
              className="h-10 w-full rounded-lg bg-white px-2 text-[15px] ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500 focus:outline-none sm:text-sm"
            >
              {[...new Set([...VAT_RATES, line.vatRate])].map((r) => (
                <option key={r} value={r}>
                  {formatNumber(r)} %
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="mt-2 flex justify-end text-sm sm:pl-6">
        <span className="text-slate-400">Total HT&nbsp;</span>
        <span className="font-display font-bold text-slate-900 tabular-nums">{formatEUR(line.quantity * line.unitPrice)}</span>
      </div>
    </div>
  )
}

function StatusPicker({ value, onChange }: { value: QuoteStatus; onChange: (s: QuoteStatus) => void }) {
  const [open, setOpen] = useState(false)
  const m = STATUS_META[value]
  return (
    <div className="relative">
      <button onClick={() => setOpen(!open)} className={cx('inline-flex items-center gap-1.5 rounded-full py-1 pr-2 pl-2.5 text-xs font-semibold cursor-pointer', m.className)}>
        <span className={cx('h-1.5 w-1.5 rounded-full', m.dot)} />
        {m.label}
        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute left-0 z-40 mt-1.5 w-40 animate-fade-up overflow-hidden rounded-xl bg-white py-1 shadow-lift ring-1 ring-slate-200">
            {(Object.keys(STATUS_META) as QuoteStatus[]).map((s) => (
              <button
                key={s}
                onClick={() => {
                  onChange(s)
                  setOpen(false)
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <span className={cx('h-2 w-2 rounded-full', STATUS_META[s].dot)} />
                {STATUS_META[s].label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function SendDialog({ quote, company, onClose, onSent }: { quote: Quote; company: Company; onClose: () => void; onSent: () => void }) {
  const t = computeTotals(quote, company)
  const total = formatEUR(company.vatExempt ? t.totalHT : t.totalTTC)
  const fileName = quoteFileName(quote)
  const subject = `Devis ${quote.number}${quote.title ? ` — ${quote.title}` : ''}`
  const body = `Bonjour${quote.client.name ? ` ${quote.client.name}` : ''},

Veuillez trouver ci-joint notre devis n° ${quote.number}${quote.title ? ` concernant : ${quote.title.toLowerCase()}` : ''}, pour un montant de ${total}${company.vatExempt ? '' : ' TTC'}.

Ce devis est valable ${quote.validityDays} jours. Pour l'accepter, il vous suffit de nous le retourner daté et signé avec la mention « Bon pour accord ».

Je reste à votre disposition pour toute question.

Cordialement,
${company.owner || company.name}
${company.name}${company.phone ? `\n${company.phone}` : ''}`

  const pdfBlob = () => buildQuotePdf(quote, company).output('blob')
  const file = () => new File([pdfBlob()], fileName, { type: 'application/pdf' })
  const canShareFiles = typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [new File([''], 'a.pdf', { type: 'application/pdf' })] })

  const download = () => {
    const url = URL.createObjectURL(pdfBlob())
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div className="w-full max-w-md animate-fade-up rounded-t-3xl bg-white p-6 shadow-lift sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-xl font-bold">Envoyer le devis</h3>
            <p className="mt-1 text-sm text-slate-500">
              {quote.number} · {total}
            </p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-6 space-y-2.5">
          {canShareFiles && (
            <button
              onClick={async () => {
                try {
                  await navigator.share({ files: [file()], title: subject, text: body })
                  onSent()
                } catch {
                  /* cancelled */
                }
              }}
              className="flex w-full items-center gap-4 rounded-2xl bg-gradient-to-br from-brand-600 to-violet-600 p-4 text-left text-white shadow-[0_10px_30px_-10px_rgb(79_70_229/0.8)] cursor-pointer"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15">
                <Share2 className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-semibold">Partager le PDF</span>
                <span className="block text-sm text-white/75">WhatsApp, SMS, Mail, Messenger…</span>
              </span>
            </button>
          )}
          <button
            onClick={() => {
              download()
              const to = quote.client.email ? encodeURIComponent(quote.client.email) : ''
              window.location.href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
              toast.success('PDF téléchargé : joignez-le à votre email')
              onSent()
            }}
            className="flex w-full items-center gap-4 rounded-2xl p-4 text-left ring-1 ring-slate-200 transition hover:bg-slate-50 cursor-pointer"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <Mail className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-semibold text-slate-900">Par email</span>
              <span className="block text-sm text-slate-500">{quote.client.email || 'Message pré-rédigé, PDF à joindre'}</span>
            </span>
          </button>
          <button
            onClick={() => {
              download()
              toast.success('PDF téléchargé')
              onSent()
            }}
            className="flex w-full items-center gap-4 rounded-2xl p-4 text-left ring-1 ring-slate-200 transition hover:bg-slate-50 cursor-pointer"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Download className="h-5 w-5" />
            </span>
            <span>
              <span className="block font-semibold text-slate-900">Télécharger le PDF</span>
              <span className="block text-sm text-slate-500">{fileName}</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  )
}

function mergeParsed(quote: Quote, parsed: ParsedQuote): Partial<Quote> {
  const client = { ...quote.client }
  for (const [k, v] of Object.entries(parsed.client) as [keyof Quote['client'], string][]) {
    if (v && !client[k]) client[k] = v
  }
  const newLines = parsed.lines.map((l) => ({ ...l, id: uid() }))
  return {
    client,
    title: quote.title || parsed.title,
    lines: [...quote.lines, ...newLines],
    notes: [quote.notes, parsed.notes].filter(Boolean).join('\n'),
  }
}

export function QuoteEditor({ id }: { id: string }) {
  const { quotes, company, catalog } = useApp()
  const quote = quotes.find((q) => q.id === id)
  const [voiceOpen, setVoiceOpen] = useState(() => location.hash.includes('voice=1') || (quote?.lines.length ?? 0) === 0)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<'edit' | 'preview'>('edit')
  const [sending, setSending] = useState(false)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const autoStart = useMemo(() => location.hash.includes('voice=1'), [])

  if (!quote || !company) {
    return (
      <div className="p-10 text-center">
        <p className="text-slate-500">Ce devis n'existe plus.</p>
        <Button className="mt-4" variant="secondary" onClick={() => navigate('/')}>
          Retour
        </Button>
      </div>
    )
  }

  const t = computeTotals(quote, company)
  const update = (patch: Partial<Quote>) => actions.updateQuote(quote.id, patch)
  const setClient = (k: keyof Quote['client'], v: string) => update({ client: { ...quote.client, [k]: v } })
  const setLine = (lineId: string, l: QuoteLine) => update({ lines: quote.lines.map((x) => (x.id === lineId ? l : x)) })
  const addLine = (partial?: Partial<QuoteLine>) =>
    update({
      lines: [
        ...quote.lines,
        { id: uid(), description: '', details: '', quantity: 1, unit: 'u', unitPrice: 0, vatRate: company.vatExempt ? 0 : company.defaultVat, ...partial },
      ],
    })

  const handleDictation = async (text: string) => {
    setBusy(true)
    try {
      const parsed = await analyzeDictation(text, company, catalog)
      if (!parsed.lines.length && !Object.keys(parsed.client).length) {
        toast.error("Je n'ai pas trouvé de prestation. Essayez : « pose d'un robinet, 80 euros ».")
        return
      }
      update({ ...mergeParsed(quote, parsed), transcript: [quote.transcript, text].filter(Boolean).join('\n') })
      setVoiceOpen(false)
      if (location.hash.includes('voice=1')) history.replaceState(null, '', `#/devis/${quote.id}`)
      const n = parsed.lines.length
      toast.success(`${n} ligne${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''}${parsed.source === 'local' ? '' : ' ✦'}`)
    } finally {
      setBusy(false)
    }
  }

  const markSent = () => {
    actions.learnFromQuote(quote)
    if (quote.status === 'draft') update({ status: 'sent' })
    setSending(false)
  }

  const missing = [!quote.client.name && 'le nom du client', quote.lines.length === 0 && 'au moins une ligne'].filter(Boolean)
  const totalLabel = company.vatExempt ? 'Total net' : 'Total TTC'
  const totalValue = company.vatExempt ? t.totalHT : t.totalTTC

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-8 sm:py-8">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => navigate('/')} className="rounded-xl p-2 text-slate-500 ring-1 ring-slate-200 transition hover:bg-white hover:text-slate-900 cursor-pointer" aria-label="Retour">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <h1 className="truncate text-xl font-extrabold sm:text-2xl">{quote.client.name || 'Nouveau devis'}</h1>
            <StatusPicker value={quote.status} onChange={(s) => update({ status: s })} />
          </div>
          <p className="text-sm text-slate-500">{quote.number}</p>
        </div>
        <div className="hidden items-center gap-2 sm:flex">
          <Button
            variant="secondary"
            icon={<Download className="h-4 w-4" />}
            onClick={() => {
              buildQuotePdf(quote, company).save(quoteFileName(quote))
              actions.learnFromQuote(quote)
            }}
          >
            PDF
          </Button>
          <Button icon={<Send className="h-4 w-4" />} onClick={() => setSending(true)} disabled={missing.length > 0} title={missing.length ? `Ajoutez ${missing.join(' et ')}` : ''}>
            Envoyer
          </Button>
        </div>
      </div>

      {/* mobile tabs */}
      <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-200/60 p-1 lg:hidden">
        {(['edit', 'preview'] as const).map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cx('flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition cursor-pointer', tab === k ? 'bg-white text-slate-900 shadow-soft' : 'text-slate-500')}
          >
            {k === 'edit' ? <PencilLine className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            {k === 'edit' ? 'Modifier' : 'Aperçu'}
          </button>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        {/* editor column */}
        <div className={cx('space-y-5', tab === 'preview' && 'hidden lg:block')}>
          {voiceOpen ? (
            <VoicePanel compact={quote.lines.length > 0} busy={busy} onSubmit={handleDictation} autoStart={autoStart} onClose={quote.lines.length > 0 ? () => setVoiceOpen(false) : undefined} />
          ) : (
            <button
              onClick={() => setVoiceOpen(true)}
              className="group flex w-full items-center gap-4 rounded-2xl bg-ink p-4 text-left text-white shadow-lift transition hover:brightness-110 cursor-pointer"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-600 shadow-[0_0_30px_-6px_rgb(99_102_241/0.9)]">
                <Mic className="h-5 w-5" />
              </span>
              <span className="flex-1">
                <span className="block font-semibold">Compléter à la voix</span>
                <span className="block text-sm text-slate-400">Ajoutez des prestations en parlant</span>
              </span>
              <Sparkles className="h-5 w-5 text-brand-300 transition group-hover:rotate-12" />
            </button>
          )}

          {/* client */}
          <Card className="p-5">
            <div className="mb-4 flex items-center gap-2">
              <User className="h-4.5 w-4.5 text-slate-400" />
              <h2 className="text-base font-bold">Client</h2>
            </div>
            <div className="grid gap-3 sm:grid-cols-6">
              <Field label="Nom ou société" className="sm:col-span-6">
                <Input value={quote.client.name} onChange={(e) => setClient('name', e.target.value)} placeholder="Ex : M. Dupont" />
              </Field>
              <Field label="Adresse" className="sm:col-span-6">
                <Input value={quote.client.address} onChange={(e) => setClient('address', e.target.value)} placeholder="Numéro et rue" />
              </Field>
              <Field label="Code postal" className="sm:col-span-2">
                <Input value={quote.client.zip} onChange={(e) => setClient('zip', e.target.value)} inputMode="numeric" />
              </Field>
              <Field label="Ville" className="sm:col-span-4">
                <Input value={quote.client.city} onChange={(e) => setClient('city', e.target.value)} />
              </Field>
              <Field label="Email" className="sm:col-span-3">
                <Input value={quote.client.email} onChange={(e) => setClient('email', e.target.value)} type="email" placeholder="Pour l'envoi" />
              </Field>
              <Field label="Téléphone" className="sm:col-span-3">
                <Input value={quote.client.phone} onChange={(e) => setClient('phone', e.target.value)} type="tel" />
              </Field>
            </div>
          </Card>

          {/* lines */}
          <div>
            <div className="mb-3 space-y-3">
              <Field label="Objet du devis">
                <Input value={quote.title} onChange={(e) => update({ title: e.target.value })} placeholder="Ex : Rénovation de la salle de bain" />
              </Field>
            </div>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">
                Prestations <span className="font-normal text-slate-400">({quote.lines.length})</span>
              </h2>
            </div>
            <div className="space-y-2.5">
              {quote.lines.map((l, i) => (
                <LineRow key={l.id} index={i} line={l} company={company} onChange={(nl) => setLine(l.id, nl)} onDelete={() => update({ lines: quote.lines.filter((x) => x.id !== l.id) })} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => addLine()}>
                Ajouter une ligne
              </Button>
              {catalog.length > 0 && (
                <div className="relative">
                  <Button variant="secondary" size="sm" icon={<BookOpen className="h-4 w-4" />} onClick={() => setCatalogOpen(!catalogOpen)}>
                    Mes prestations
                  </Button>
                  {catalogOpen && (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setCatalogOpen(false)} />
                      <div className="absolute left-0 z-40 mt-1.5 max-h-72 w-80 animate-fade-up overflow-y-auto rounded-xl bg-white py-1 shadow-lift ring-1 ring-slate-200">
                        {catalog.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => {
                              addLine({ description: c.description, unit: c.unit, unitPrice: c.unitPrice, vatRate: company.vatExempt ? 0 : c.vatRate })
                              setCatalogOpen(false)
                            }}
                            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm hover:bg-slate-50 cursor-pointer"
                          >
                            <span className="truncate text-slate-800">{c.description}</span>
                            <span className="shrink-0 text-slate-500 tabular-nums">
                              {formatEUR(c.unitPrice)} / {c.unit}
                            </span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* totals & conditions */}
          <Card className="p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Remise (%)">
                <NumberInput value={quote.discountPercent} onChange={(n) => update({ discountPercent: Math.min(100, Math.max(0, n)) })} className="h-11 rounded-xl text-left" />
              </Field>
              <Field label="Acompte (%)">
                <NumberInput value={quote.depositPercent} onChange={(n) => update({ depositPercent: Math.min(100, Math.max(0, n)) })} className="h-11 rounded-xl text-left" />
              </Field>
              <Field label="Date du devis">
                <Input type="date" value={quote.date} onChange={(e) => update({ date: e.target.value })} />
              </Field>
              <Field label="Validité (jours)">
                <NumberInput value={quote.validityDays} onChange={(n) => update({ validityDays: Math.max(1, Math.round(n)) })} className="h-11 rounded-xl text-left" />
              </Field>
              <Field label="Notes pour le client" className="sm:col-span-2">
                <Textarea rows={2} value={quote.notes} onChange={(e) => update({ notes: e.target.value })} placeholder="Délais d'intervention, accès au chantier…" />
              </Field>
            </div>
            <div className="mt-5 space-y-1.5 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Total HT</span>
                <span className="tabular-nums">{formatEUR(t.subtotal)}</span>
              </div>
              {t.discount > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Remise</span>
                  <span className="tabular-nums">- {formatEUR(t.discount)}</span>
                </div>
              )}
              {t.vat.map((v) => (
                <div key={v.rate} className="flex justify-between text-slate-500">
                  <span>TVA {formatNumber(v.rate)} %</span>
                  <span className="tabular-nums">{formatEUR(v.amount)}</span>
                </div>
              ))}
              <div className="flex items-baseline justify-between pt-2">
                <span className="font-semibold">{totalLabel}</span>
                <span className="font-display text-2xl font-extrabold tabular-nums">{formatEUR(totalValue)}</span>
              </div>
              {t.deposit > 0 && (
                <div className="flex justify-between text-slate-500">
                  <span>Acompte à la signature</span>
                  <span className="tabular-nums">{formatEUR(t.deposit)}</span>
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* preview column */}
        <div className={cx(tab === 'edit' && 'hidden lg:block')}>
          <div className="lg:sticky lg:top-8">
            <div className="mb-3 hidden items-center justify-between lg:flex">
              <p className="text-sm font-semibold text-slate-500">Aperçu en direct</p>
              <p className="text-sm text-slate-400">A4 · PDF</p>
            </div>
            <QuotePreview quote={quote} company={company} />
          </div>
        </div>
      </div>

      {/* mobile action bar */}
      <div className="fixed inset-x-0 bottom-[76px] z-30 px-4 sm:hidden">
        <div className="flex items-center gap-2 rounded-2xl bg-white/95 p-2 pl-4 shadow-lift ring-1 ring-slate-200 backdrop-blur">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-slate-500">{totalLabel}</p>
            <p className="font-display text-lg leading-tight font-extrabold tabular-nums">{formatEUR(totalValue)}</p>
          </div>
          <button
            onClick={() => buildQuotePdf(quote, company).save(quoteFileName(quote))}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 ring-1 ring-slate-200 cursor-pointer"
            aria-label="Télécharger le PDF"
          >
            <Download className="h-5 w-5" />
          </button>
          <Button
            onClick={() => (missing.length ? toast.error(`Ajoutez ${missing.join(' et ')}`) : setSending(true))}
            icon={<Send className="h-4 w-4" />}
            className={missing.length ? 'opacity-60' : ''}
          >
            Envoyer
          </Button>
        </div>
      </div>
      <div className="h-20 sm:hidden" />

      {sending && <SendDialog quote={quote} company={company} onClose={() => setSending(false)} onSent={markSent} />}
    </div>
  )
}
