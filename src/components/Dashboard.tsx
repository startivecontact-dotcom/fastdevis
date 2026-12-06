import { ChevronRight, Copy, FileText, Mic, MoreHorizontal, Search, Trash2, TrendingUp, Clock, CheckCircle2, Sparkles } from 'lucide-react'
import { useMemo, useState } from 'react'
import { startNewQuote } from '../App'
import { formatDate, formatEUR, relativeTime } from '../lib/format'
import { navigate } from '../lib/router'
import { actions, useApp } from '../lib/store'
import { computeTotals } from '../lib/totals'
import { STATUS_META, type QuoteStatus } from '../types'
import { Card, ConfirmDialog, cx, toast } from './ui'

const FILTERS: { value: QuoteStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'Tous' },
  { value: 'draft', label: 'Brouillons' },
  { value: 'sent', label: 'Envoyés' },
  { value: 'accepted', label: 'Acceptés' },
  { value: 'refused', label: 'Refusés' },
]

function greeting() {
  const h = new Date().getHours()
  return h < 5 ? 'Bonsoir' : h < 18 ? 'Bonjour' : 'Bonsoir'
}

export function StatusBadge({ status }: { status: QuoteStatus }) {
  const m = STATUS_META[status]
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', m.className)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', m.dot)} />
      {m.label}
    </span>
  )
}

export function Dashboard() {
  const { company, quotes } = useApp()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<QuoteStatus | 'all'>('all')
  const [menu, setMenu] = useState<string | null>(null)
  const [toDelete, setToDelete] = useState<string | null>(null)

  const withTotals = useMemo(() => quotes.map((q) => ({ q, t: computeTotals(q, company!) })), [quotes, company])

  const stats = useMemo(() => {
    const now = new Date()
    const month = (ts: number) => {
      const d = new Date(ts)
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    }
    const amount = (x: (typeof withTotals)[number]) => (company!.vatExempt ? x.t.totalHT : x.t.totalTTC)
    const accepted = withTotals.filter((x) => x.q.status === 'accepted')
    const decided = withTotals.filter((x) => x.q.status === 'accepted' || x.q.status === 'refused').length
    return {
      signedMonth: accepted.filter((x) => month(x.q.updatedAt)).reduce((s, x) => s + amount(x), 0),
      pending: withTotals.filter((x) => x.q.status === 'sent').reduce((s, x) => s + amount(x), 0),
      pendingCount: withTotals.filter((x) => x.q.status === 'sent').length,
      rate: decided ? Math.round((accepted.length / decided) * 100) : null,
      monthCount: withTotals.filter((x) => month(x.q.createdAt)).length,
    }
  }, [withTotals, company])

  const visible = withTotals.filter(({ q }) => {
    if (filter !== 'all' && q.status !== filter) return false
    if (!query.trim()) return true
    const s = query.toLowerCase()
    return [q.client.name, q.title, q.number, q.client.city].some((v) => v?.toLowerCase().includes(s))
  })

  const firstName = company?.owner.split(' ')[0]

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-slate-500">{formatDate(new Date().toISOString().slice(0, 10), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1 className="mt-1 text-3xl font-extrabold text-slate-900 sm:text-4xl">
            {greeting()}
            {firstName ? `, ${firstName}` : ''}
          </h1>
        </div>
      </header>

      {/* hero CTA */}
      <button
        onClick={startNewQuote}
        className="group relative mt-6 flex w-full items-center gap-5 overflow-hidden rounded-3xl bg-ink p-5 text-left text-white shadow-lift transition hover:shadow-2xl sm:p-7 cursor-pointer"
      >
        <div className="absolute -top-24 -right-10 h-72 w-72 rounded-full bg-brand-600/50 blur-[90px] transition group-hover:bg-brand-500/60" />
        <div className="absolute -bottom-32 left-1/3 h-64 w-64 rounded-full bg-violet-600/30 blur-[90px]" />
        <span className="relative flex h-16 w-16 shrink-0 items-center justify-center sm:h-20 sm:w-20">
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-500" />
          <span className="relative flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-violet-600 shadow-[0_0_40px_-4px_rgb(99_102_241/0.9)]">
            <Mic className="h-7 w-7 sm:h-9 sm:w-9" />
          </span>
        </span>
        <span className="relative min-w-0 flex-1">
          <span className="block font-display text-xl font-bold sm:text-2xl">Nouveau devis vocal</span>
          <span className="mt-1 block text-sm text-slate-300 sm:text-base">
            <span className="hidden sm:inline">Ex : </span>« Pour Mme Martin, pose de 3 prises à 45 euros et le déplacement 30 euros »
          </span>
        </span>
        <ChevronRight className="relative hidden h-6 w-6 text-white/50 transition group-hover:translate-x-1 group-hover:text-white sm:block" />
      </button>

      {/* KPIs */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: CheckCircle2, label: 'Signé ce mois', value: formatEUR(stats.signedMonth), tone: 'text-emerald-600 bg-emerald-50' },
          { icon: Clock, label: 'En attente de réponse', value: formatEUR(stats.pending), sub: `${stats.pendingCount} devis`, tone: 'text-blue-600 bg-blue-50' },
          { icon: TrendingUp, label: 'Taux de signature', value: stats.rate === null ? '—' : `${stats.rate} %`, tone: 'text-violet-600 bg-violet-50' },
          { icon: FileText, label: 'Devis ce mois', value: String(stats.monthCount), tone: 'text-amber-600 bg-amber-50' },
        ].map(({ icon: Icon, label, value, sub, tone }) => (
          <Card key={label} className="p-4 sm:p-5">
            <span className={cx('flex h-9 w-9 items-center justify-center rounded-xl', tone)}>
              <Icon className="h-4.5 w-4.5" />
            </span>
            <p className="mt-3 text-xs font-medium text-slate-500 sm:text-sm">{label}</p>
            <p className="mt-0.5 font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{value}</p>
            {sub && <p className="text-xs text-slate-400">{sub}</p>}
          </Card>
        ))}
      </div>

      {/* list */}
      <section className="mt-10">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-xl font-bold">Mes devis</h2>
          {quotes.length > 0 && (
            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un client, un n°…"
                className="h-10 w-full rounded-xl bg-white pr-3 pl-10 text-sm ring-1 ring-slate-200 placeholder:text-slate-400 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
            </div>
          )}
        </div>

        {quotes.length > 0 && (
          <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {FILTERS.map((f) => {
              const count = f.value === 'all' ? quotes.length : quotes.filter((q) => q.status === f.value).length
              return (
                <button
                  key={f.value}
                  onClick={() => setFilter(f.value)}
                  className={cx(
                    'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition cursor-pointer',
                    filter === f.value ? 'bg-ink text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-slate-300',
                  )}
                >
                  {f.label} <span className={cx('ml-1', filter === f.value ? 'text-white/60' : 'text-slate-400')}>{count}</span>
                </button>
              )
            })}
          </div>
        )}

        {quotes.length === 0 ? (
          <Card className="bg-grid mt-4 flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
              <Sparkles className="h-7 w-7" />
            </span>
            <h3 className="mt-4 text-lg font-bold">Votre premier devis en 30 secondes</h3>
            <p className="mt-1 max-w-md text-sm text-slate-500">
              Appuyez sur le micro et décrivez simplement le travail et vos prix, comme si vous parliez à votre client.
            </p>
            <button onClick={startNewQuote} className="mt-6 inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-5 font-semibold text-white shadow-[0_8px_24px_-8px_rgb(79_70_229/0.7)] transition hover:bg-brand-700 cursor-pointer">
              <Mic className="h-5 w-5" /> Créer un devis
            </button>
          </Card>
        ) : (
          <Card className="mt-4 divide-y divide-slate-100 overflow-visible">
            {visible.length === 0 && <p className="p-8 text-center text-sm text-slate-500">Aucun devis ne correspond.</p>}
            {visible.map(({ q, t }) => (
              <div key={q.id} className="group relative flex items-center gap-3 px-4 py-3.5 transition first:rounded-t-2xl last:rounded-b-2xl hover:bg-slate-50 sm:gap-4 sm:px-5">
                <button onClick={() => navigate(`/devis/${q.id}`)} className="flex min-w-0 flex-1 items-center gap-3 text-left sm:gap-4 cursor-pointer">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold text-white"
                    style={{ background: `linear-gradient(135deg, ${company!.color}, ${company!.color}cc)` }}
                  >
                    {(q.client.name || '?').replace(/^(M\.|Mme|Mlle|Société)\s*/i, '').charAt(0).toUpperCase() || '?'}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-slate-900">{q.client.name || 'Client sans nom'}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {q.number} · {q.title || `${q.lines.length} ligne${q.lines.length > 1 ? 's' : ''}`}
                    </span>
                  </span>
                  <span className="hidden w-28 text-xs text-slate-400 md:block">{relativeTime(q.updatedAt)}</span>
                  <span className="hidden sm:block">
                    <StatusBadge status={q.status} />
                  </span>
                  <span className="text-right">
                    <span className="block font-display text-sm font-bold text-slate-900 sm:text-base">{formatEUR(company!.vatExempt ? t.totalHT : t.totalTTC)}</span>
                    <span className="block sm:hidden">
                      <span className={cx('text-[11px] font-medium', STATUS_META[q.status].className.split(' ')[1])}>{STATUS_META[q.status].label}</span>
                    </span>
                  </span>
                </button>
                <div className="relative">
                  <button onClick={() => setMenu(menu === q.id ? null : q.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 cursor-pointer" aria-label="Actions">
                    <MoreHorizontal className="h-5 w-5" />
                  </button>
                  {menu === q.id && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setMenu(null)} />
                      <div className="absolute right-0 z-20 mt-1 w-44 animate-fade-up overflow-hidden rounded-xl bg-white py-1 shadow-lift ring-1 ring-slate-200">
                        <button
                          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer"
                          onClick={() => {
                            const c = actions.duplicateQuote(q.id)
                            setMenu(null)
                            if (c) {
                              toast.success(`Devis dupliqué : ${c.number}`)
                              navigate(`/devis/${c.id}`)
                            }
                          }}
                        >
                          <Copy className="h-4 w-4" /> Dupliquer
                        </button>
                        <button
                          className="flex w-full items-center gap-2 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 cursor-pointer"
                          onClick={() => {
                            setToDelete(q.id)
                            setMenu(null)
                          }}
                        >
                          <Trash2 className="h-4 w-4" /> Supprimer
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </Card>
        )}
      </section>

      <ConfirmDialog
        open={!!toDelete}
        title="Supprimer ce devis ?"
        message="Cette action est définitive."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => {
          if (toDelete) actions.deleteQuote(toDelete)
          toast.success('Devis supprimé')
        }}
        onClose={() => setToDelete(null)}
      />
    </div>
  )
}
