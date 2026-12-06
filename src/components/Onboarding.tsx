import { ArrowLeft, ArrowRight, Check, FileText, Mic, Send, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { actions, DEFAULT_COMPANY } from '../lib/store'
import type { Company } from '../types'
import { BillingSection, ContactSection, IdentitySection } from './CompanyForm'
import { BrandMark, Button, cx, toast } from './ui'

const STEPS = [
  { title: 'Votre entreprise', subtitle: 'Le nom, le logo et la couleur qui apparaîtront sur vos devis.' },
  { title: 'Vos coordonnées', subtitle: 'Pour que vos clients puissent vous joindre — et vos devis soient conformes.' },
  { title: 'Vos conditions', subtitle: 'TVA, acompte, paiement : réglé une fois pour toutes.' },
]

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0)
  const [company, setCompany] = useState<Company>(DEFAULT_COMPANY)
  const canNext = step !== 0 || company.name.trim().length > 1

  const finish = () => {
    actions.saveCompany(company)
    toast.success('Bienvenue ! Votre espace est prêt.')
    onDone()
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[minmax(380px,0.9fr)_1.1fr]">
      {/* brand panel */}
      <aside className="relative hidden overflow-hidden bg-ink p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -top-40 -left-40 h-[520px] w-[520px] rounded-full bg-brand-600/40 blur-[120px]" />
        <div className="absolute -right-32 bottom-0 h-[420px] w-[420px] rounded-full bg-violet-600/30 blur-[120px]" />
        <div className="relative flex items-center gap-3">
          <BrandMark />
          <span className="font-display text-xl font-bold">FastDevis</span>
        </div>
        <div className="relative mt-auto mb-auto pt-16">
          <h1 className="text-5xl leading-[1.05] font-extrabold">
            Dites-le.
            <br />
            <span className="bg-gradient-to-r from-brand-300 to-violet-300 bg-clip-text text-transparent">C'est chiffré.</span>
          </h1>
          <p className="mt-5 max-w-sm text-lg text-slate-300">Dictez votre prestation, FastDevis rédige un devis professionnel prêt à envoyer à votre client.</p>

          <div className="mt-10 max-w-sm space-y-3">
            {[
              { icon: Mic, t: '« Remplacement du chauffe-eau, 650 euros… »' },
              { icon: Sparkles, t: 'Les lignes, la TVA et les totaux se remplissent seuls' },
              { icon: Send, t: 'PDF à votre image, envoyé en un geste' },
            ].map(({ icon: Icon, t }, i) => (
              <div key={i} className="flex animate-fade-up items-center gap-3 rounded-2xl bg-white/5 p-3.5 ring-1 ring-white/10 backdrop-blur" style={{ animationDelay: `${150 + i * 120}ms` }}>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                  <Icon className="h-4.5 w-4.5 text-brand-200" />
                </span>
                <span className="text-sm text-slate-200">{t}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-slate-500">Vos données restent sur votre appareil.</p>
      </aside>

      {/* wizard */}
      <main className="flex min-h-dvh flex-col bg-white lg:bg-slate-50">
        <div className="flex items-center gap-3 p-5 lg:hidden">
          <BrandMark className="h-8 w-8" />
          <span className="font-display text-lg font-bold">FastDevis</span>
        </div>
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pb-8 lg:justify-center lg:py-12">
          <div className="mb-8 flex items-center gap-2">
            {STEPS.map((_, i) => (
              <div key={i} className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                <div className={cx('h-full rounded-full bg-brand-600 transition-all duration-500', i <= step ? 'w-full' : 'w-0')} />
              </div>
            ))}
          </div>
          <p className="text-sm font-semibold text-brand-600">Étape {step + 1} sur {STEPS.length}</p>
          <h2 className="mt-1 text-3xl font-extrabold text-slate-900">{STEPS[step].title}</h2>
          <p className="mt-2 text-slate-500">{STEPS[step].subtitle}</p>

          <div key={step} className="mt-8 animate-fade-up lg:rounded-2xl lg:bg-white lg:p-6 lg:shadow-soft lg:ring-1 lg:ring-slate-200/70">
            {step === 0 && <IdentitySection value={company} onChange={setCompany} />}
            {step === 1 && <ContactSection value={company} onChange={setCompany} />}
            {step === 2 && <BillingSection value={company} onChange={setCompany} />}
          </div>

          <div className="sticky bottom-0 mt-8 flex items-center justify-between gap-3 bg-white/90 py-3 backdrop-blur lg:static lg:bg-transparent">
            {step > 0 ? (
              <Button variant="ghost" onClick={() => setStep(step - 1)} icon={<ArrowLeft className="h-4 w-4" />}>
                Retour
              </Button>
            ) : (
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <FileText className="h-4 w-4" /> 2 minutes, une seule fois
              </span>
            )}
            {step < STEPS.length - 1 ? (
              <Button size="lg" disabled={!canNext} onClick={() => setStep(step + 1)}>
                Continuer <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button size="lg" onClick={finish} icon={<Check className="h-5 w-5" />}>
                C'est parti
              </Button>
            )}
          </div>
          {step > 0 && step < STEPS.length - 1 && (
            <button onClick={() => setStep(step + 1)} className="mx-auto mt-1 text-sm text-slate-500 hover:text-slate-800 cursor-pointer">
              Compléter plus tard
            </button>
          )}
        </div>
      </main>
    </div>
  )
}
