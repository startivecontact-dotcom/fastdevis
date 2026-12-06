import { Building2, Database, Download, Phone, Plus, Receipt, Tags, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { formatEUR, uid } from '../lib/format'
import { actions, getState, useApp, type AppState } from '../lib/store'
import { UNITS, type CatalogItem, type Company } from '../types'
import { BillingSection, ContactSection, IdentitySection } from './CompanyForm'
import { Button, Card, ConfirmDialog, cx, toast } from './ui'

type Tab = 'identity' | 'contact' | 'billing' | 'catalog' | 'data'
const TABS: { id: Tab; label: string; icon: typeof Building2 }[] = [
  { id: 'identity', label: 'Entreprise', icon: Building2 },
  { id: 'contact', label: 'Coordonnées', icon: Phone },
  { id: 'billing', label: 'Facturation', icon: Receipt },
  { id: 'catalog', label: 'Prestations', icon: Tags },
  { id: 'data', label: 'Données', icon: Database },
]

function CatalogEditor() {
  const { catalog, company } = useApp()
  const update = (id: string, patch: Partial<CatalogItem>) => actions.saveCatalog(catalog.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  return (
    <div>
      <p className="text-sm text-slate-500">
        Vos prestations habituelles et leurs prix. Elles sont mémorisées automatiquement à chaque devis envoyé : si vous dictez « déplacement » sans prix, FastDevis reprend le vôtre.
      </p>
      <div className="mt-5 space-y-2">
        {catalog.length === 0 && <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">Aucune prestation enregistrée pour l'instant.</p>}
        {catalog.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl p-2 ring-1 ring-slate-200 sm:flex-nowrap">
            <input
              value={c.description}
              onChange={(e) => update(c.id, { description: e.target.value })}
              className="h-10 min-w-0 flex-1 basis-full rounded-lg px-2.5 text-sm font-medium hover:bg-slate-50 focus:bg-white focus:ring-2 focus:ring-brand-500 focus:outline-none sm:basis-auto"
            />
            <div className="relative w-28">
              <input
                inputMode="decimal"
                defaultValue={String(c.unitPrice).replace('.', ',')}
                onBlur={(e) => update(c.id, { unitPrice: parseFloat(e.target.value.replace(',', '.')) || 0 })}
                className="h-10 w-full rounded-lg pr-7 pl-2.5 text-right text-sm tabular-nums ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500 focus:outline-none"
              />
              <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-sm text-slate-400">€</span>
            </div>
            <select
              value={c.unit}
              onChange={(e) => update(c.id, { unit: e.target.value as CatalogItem['unit'] })}
              className="h-10 rounded-lg px-2 text-sm ring-1 ring-slate-200 focus:ring-2 focus:ring-brand-500 focus:outline-none"
            >
              {UNITS.map((u) => (
                <option key={u.value} value={u.value}>
                  / {u.value}
                </option>
              ))}
            </select>
            <button onClick={() => actions.saveCatalog(catalog.filter((x) => x.id !== c.id))} className="rounded-lg p-2 text-slate-300 hover:bg-rose-50 hover:text-rose-600 cursor-pointer" aria-label="Supprimer">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <Button
        className="mt-3"
        variant="secondary"
        size="sm"
        icon={<Plus className="h-4 w-4" />}
        onClick={() =>
          actions.saveCatalog([{ id: uid(), description: 'Nouvelle prestation', unit: 'u', unitPrice: 0, vatRate: company?.defaultVat ?? 20, uses: 0 }, ...catalog])
        }
      >
        Ajouter
      </Button>
      {catalog.length > 0 && <p className="mt-4 text-xs text-slate-400">{catalog.length} prestations · valeur moyenne {formatEUR(catalog.reduce((s, c) => s + c.unitPrice, 0) / catalog.length)}</p>}
    </div>
  )
}

function DataPanel() {
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const { quotes } = useApp()
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-500">
        Vos données ({quotes.length} devis) sont enregistrées uniquement dans ce navigateur. Faites une sauvegarde régulière pour les conserver ou les transférer sur un autre appareil.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon={<Download className="h-4 w-4" />}
          onClick={() => {
            const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' })
            const a = document.createElement('a')
            a.href = URL.createObjectURL(blob)
            a.download = `fastdevis-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`
            a.click()
          }}
        >
          Exporter une sauvegarde
        </Button>
        <Button variant="secondary" icon={<Upload className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>
          Restaurer
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              const data = JSON.parse(await f.text()) as AppState
              if (!Array.isArray(data.quotes)) throw new Error()
              actions.importAll(data)
              toast.success('Sauvegarde restaurée')
            } catch {
              toast.error('Fichier de sauvegarde invalide')
            }
            e.target.value = ''
          }}
        />
      </div>
      <div className="rounded-xl bg-rose-50/60 p-4 ring-1 ring-rose-100">
        <p className="text-sm font-semibold text-rose-700">Zone sensible</p>
        <p className="mt-1 text-sm text-rose-600/80">Efface l'entreprise, tous les devis et les prestations de cet appareil.</p>
        <Button className="mt-3" variant="danger" size="sm" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmReset(true)}>
          Tout effacer
        </Button>
      </div>
      <ConfirmDialog
        open={confirmReset}
        title="Tout effacer ?"
        message="Toutes vos données seront supprimées de cet appareil. Pensez à exporter une sauvegarde avant."
        confirmLabel="Tout effacer"
        danger
        onConfirm={() => actions.resetAll()}
        onClose={() => setConfirmReset(false)}
      />
    </div>
  )
}

export function Settings() {
  const { company } = useApp()
  const [tab, setTab] = useState<Tab>('identity')
  const [draft, setDraft] = useState<Company>(company!)
  const dirty = JSON.stringify(draft) !== JSON.stringify(company)

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-10">
      <h1 className="text-3xl font-extrabold">Paramètres</h1>
      <p className="mt-1 text-slate-500">Ces informations apparaissent sur tous vos devis.</p>

      <div className="-mx-4 mt-6 flex gap-1 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={cx(
              'flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition cursor-pointer',
              tab === id ? 'bg-white text-slate-900 shadow-soft ring-1 ring-slate-200/70' : 'text-slate-500 hover:text-slate-900',
            )}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      <Card key={tab} className="mt-4 animate-fade-up p-5 sm:p-7">
        {tab === 'identity' && <IdentitySection value={draft} onChange={setDraft} />}
        {tab === 'contact' && <ContactSection value={draft} onChange={setDraft} />}
        {tab === 'billing' && <BillingSection value={draft} onChange={setDraft} />}
        {tab === 'catalog' && <CatalogEditor />}
        {tab === 'data' && <DataPanel />}
      </Card>

      {dirty && (
        <div className="fixed inset-x-0 bottom-24 z-30 flex justify-center px-4 lg:bottom-8 lg:pl-64">
          <div className="flex animate-fade-up items-center gap-3 rounded-2xl bg-ink py-2.5 pr-2.5 pl-5 text-white shadow-lift">
            <span className="text-sm">Modifications non enregistrées</span>
            <Button size="sm" variant="ghost" className="text-white/70 hover:bg-white/10 hover:text-white" onClick={() => setDraft(company!)}>
              Annuler
            </Button>
            <Button
              size="sm"
              disabled={!draft.name.trim()}
              onClick={() => {
                actions.saveCompany(draft)
                toast.success('Paramètres enregistrés')
              }}
            >
              Enregistrer
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
