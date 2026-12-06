import { ImagePlus, Trash2 } from 'lucide-react'
import { useRef } from 'react'
import type { Company } from '../types'
import { Field, Input, Segmented, Select, Textarea, Toggle, cx, toast } from './ui'

type Props = { value: Company; onChange: (c: Company) => void }

export const BRAND_COLORS = ['#4F46E5', '#2563EB', '#0891B2', '#059669', '#65A30D', '#D97706', '#EA580C', '#DC2626', '#DB2777', '#7C3AED', '#0F172A', '#475569']

export const TRADES = [
  'Plombier',
  'Électricien',
  'Chauffagiste',
  'Peintre',
  'Plaquiste',
  'Maçon',
  'Carreleur',
  'Menuisier',
  'Couvreur',
  'Serrurier',
  'Paysagiste',
  'Climaticien',
  'Multiservice',
  'Nettoyage',
  'Informatique',
  'Photographe',
  'Coach / Formateur',
  'Consultant',
]

/** Reads an image file, downsizes it and returns a PNG data URL (keeps transparency). */
function readLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = reject
    reader.onload = () => {
      const img = new Image()
      img.onerror = reject
      img.onload = () => {
        const max = 600
        const ratio = Math.min(1, max / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * ratio) || 300
        canvas.height = Math.round(img.height * ratio) || 300
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/png'))
      }
      img.src = reader.result as string
    }
    reader.readAsDataURL(file)
  })
}

export function IdentitySection({ value, onChange }: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  const set = <K extends keyof Company>(k: K, v: Company[K]) => onChange({ ...value, [k]: v })

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4">
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={cx(
            'group relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl transition cursor-pointer',
            value.logo ? 'bg-white ring-1 ring-slate-200' : 'border-2 border-dashed border-slate-300 bg-slate-50 hover:border-brand-400 hover:bg-brand-50',
          )}
        >
          {value.logo ? (
            <img src={value.logo} alt="Logo" className="h-full w-full object-contain p-2" />
          ) : (
            <ImagePlus className="h-7 w-7 text-slate-400 group-hover:text-brand-500" />
          )}
        </button>
        <div>
          <p className="text-sm font-medium text-slate-800">Logo de l'entreprise</p>
          <p className="mt-0.5 text-xs text-slate-500">PNG ou JPG. Il apparaîtra en haut de vos devis.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className="text-sm font-semibold text-brand-600 hover:text-brand-700 cursor-pointer">
              {value.logo ? 'Changer' : 'Importer'}
            </button>
            {value.logo && (
              <button type="button" onClick={() => set('logo', null)} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-rose-600 cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" /> Retirer
              </button>
            )}
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/svg+xml"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              set('logo', await readLogo(f))
            } catch {
              toast.error("Impossible de lire cette image.")
            }
            e.target.value = ''
          }}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nom de l'entreprise *">
          <Input value={value.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex : Dupont Plomberie" autoFocus />
        </Field>
        <Field label="Votre nom">
          <Input value={value.owner} onChange={(e) => set('owner', e.target.value)} placeholder="Ex : Jean Dupont" />
        </Field>
        <Field label="Métier">
          <Input value={value.trade} onChange={(e) => set('trade', e.target.value)} placeholder="Ex : Plombier chauffagiste" list="trades" />
          <datalist id="trades">
            {TRADES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </Field>
        <Field label="Forme juridique">
          <Select value={value.legalForm} onChange={(e) => set('legalForm', e.target.value)}>
            {['Entreprise individuelle', 'Micro-entreprise', 'EURL', 'SARL', 'SASU', 'SAS', 'SA', 'Association', 'Autre'].map((f) => (
              <option key={f}>{f}</option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Couleur de vos devis">
        <div className="flex flex-wrap items-center gap-2">
          {BRAND_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => set('color', c)}
              className={cx('h-8 w-8 rounded-full transition cursor-pointer', value.color.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-offset-2 ring-slate-900 scale-110' : 'hover:scale-110')}
              style={{ background: c }}
              aria-label={c}
            />
          ))}
          <label className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full ring-1 ring-slate-200" title="Couleur personnalisée">
            <span className="absolute inset-0 bg-[conic-gradient(red,yellow,lime,aqua,blue,magenta,red)]" />
            <input type="color" value={value.color} onChange={(e) => set('color', e.target.value)} className="absolute inset-0 opacity-0" />
          </label>
        </div>
      </Field>
    </div>
  )
}

export function ContactSection({ value, onChange }: Props) {
  const set = <K extends keyof Company>(k: K, v: Company[K]) => onChange({ ...value, [k]: v })
  return (
    <div className="grid gap-4 sm:grid-cols-6">
      <Field label="Adresse" className="sm:col-span-6">
        <Input value={value.address} onChange={(e) => set('address', e.target.value)} placeholder="12 rue de la République" autoComplete="street-address" />
      </Field>
      <Field label="Code postal" className="sm:col-span-2">
        <Input value={value.zip} onChange={(e) => set('zip', e.target.value)} placeholder="69001" inputMode="numeric" autoComplete="postal-code" />
      </Field>
      <Field label="Ville" className="sm:col-span-4">
        <Input value={value.city} onChange={(e) => set('city', e.target.value)} placeholder="Lyon" autoComplete="address-level2" />
      </Field>
      <Field label="Téléphone" className="sm:col-span-3">
        <Input value={value.phone} onChange={(e) => set('phone', e.target.value)} placeholder="06 12 34 56 78" type="tel" autoComplete="tel" />
      </Field>
      <Field label="Email" className="sm:col-span-3">
        <Input value={value.email} onChange={(e) => set('email', e.target.value)} placeholder="contact@entreprise.fr" type="email" autoComplete="email" />
      </Field>
      <Field label="SIRET" className="sm:col-span-3" hint="Mention obligatoire sur vos devis.">
        <Input value={value.siret} onChange={(e) => set('siret', e.target.value)} placeholder="123 456 789 00012" inputMode="numeric" />
      </Field>
      <Field label="N° TVA intracommunautaire" className="sm:col-span-3">
        <Input value={value.vatNumber} onChange={(e) => set('vatNumber', e.target.value)} placeholder="FR12 123456789" disabled={value.vatExempt} />
      </Field>
      <Field label="Site web (optionnel)" className="sm:col-span-6">
        <Input value={value.website} onChange={(e) => set('website', e.target.value)} placeholder="www.entreprise.fr" />
      </Field>
    </div>
  )
}

export function BillingSection({ value, onChange }: Props) {
  const set = <K extends keyof Company>(k: K, v: Company[K]) => onChange({ ...value, [k]: v })
  return (
    <div className="space-y-5">
      <Toggle
        checked={value.vatExempt}
        onChange={(v) => set('vatExempt', v)}
        label="Franchise en base de TVA (auto / micro-entrepreneur)"
        description="La mention « TVA non applicable, art. 293 B du CGI » sera ajoutée automatiquement."
      />
      {!value.vatExempt && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Taux de TVA par défaut">
            <Select value={value.defaultVat} onChange={(e) => set('defaultVat', Number(e.target.value))}>
              <option value={20}>20 % — taux normal</option>
              <option value={10}>10 % — rénovation logement</option>
              <option value={5.5}>5,5 % — rénovation énergétique</option>
              <option value={2.1}>2,1 %</option>
              <option value={0}>0 %</option>
            </Select>
          </Field>
          <Field label="Quand vous dictez un prix, c'est…">
            <Segmented
              value={value.pricesSpokenAs}
              onChange={(v) => set('pricesSpokenAs', v)}
              options={[
                { value: 'HT', label: 'Hors taxes' },
                { value: 'TTC', label: 'TTC' },
              ]}
            />
          </Field>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Validité des devis (jours)">
          <Input type="number" min={1} value={value.validityDays} onChange={(e) => set('validityDays', Math.max(1, Number(e.target.value) || 30))} />
        </Field>
        <Field label="Acompte demandé (%)">
          <Input type="number" min={0} max={100} value={value.depositPercent} onChange={(e) => set('depositPercent', Math.min(100, Math.max(0, Number(e.target.value) || 0)))} />
        </Field>
      </div>
      <Field label="Conditions de paiement">
        <Textarea rows={2} value={value.paymentTerms} onChange={(e) => set('paymentTerms', e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="IBAN (optionnel)" className="sm:col-span-2">
          <Input value={value.iban} onChange={(e) => set('iban', e.target.value)} placeholder="FR76 ..." />
        </Field>
        <Field label="BIC">
          <Input value={value.bic} onChange={(e) => set('bic', e.target.value)} />
        </Field>
      </div>
      <Field label="Assurance professionnelle" hint="Obligatoire pour les métiers du bâtiment (décennale) : assureur, n° de contrat, zone couverte.">
        <Input value={value.insurance} onChange={(e) => set('insurance', e.target.value)} placeholder="Ex : AXA, contrat n° 123456, garantie décennale France" />
      </Field>
      <Field label="Mention en pied de page (optionnel)">
        <Input value={value.footerNote} onChange={(e) => set('footerNote', e.target.value)} placeholder="Ex : Artisan RGE Qualibat n° …" />
      </Field>
    </div>
  )
}
