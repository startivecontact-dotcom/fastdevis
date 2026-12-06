import { Keyboard, Loader2, Mic, Sparkles, Square, Wand2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { speechSupported, useDictation } from '../lib/speech'
import { cx } from './ui'

const EXAMPLES = [
  'Pour Monsieur Dupont, 12 rue des Lilas à Lyon. Remplacement du mitigeur de cuisine 120 euros, 2 heures de main d’œuvre à 45 euros de l’heure et le déplacement 30 euros.',
  'Pour la société Batiplus. Peinture des murs du bureau, 40 m² à 18 euros le m², plus fourniture de peinture 150 euros.',
  'Chez Madame Martin, pose de 3 prises électriques à 35 euros pièce et installation d’un tableau électrique 650 euros.',
]

type Props = {
  compact: boolean // quote already has lines: "add by voice" mode
  busy: boolean
  onSubmit: (text: string) => void
  onClose?: () => void
  autoStart?: boolean
}

export function VoicePanel({ compact, busy, onSubmit, onClose, autoStart }: Props) {
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(() => !speechSupported())
  const textRef = useRef<HTMLTextAreaElement>(null)
  const { listening, interim, error, start, stop, supported } = useDictation((chunk) =>
    setText((t) => (t ? `${t.trimEnd()} ${chunk}` : chunk.charAt(0).toUpperCase() + chunk.slice(1))),
  )

  useEffect(() => {
    if (autoStart && supported) start()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (typing) textRef.current?.focus()
  }, [typing])

  const submit = () => {
    if (listening) stop()
    const full = `${text} ${interim}`.trim()
    if (full) onSubmit(full)
  }

  const live = `${text}${interim ? (text ? ' ' : '') + interim : ''}`

  return (
    <div className={cx('relative overflow-hidden rounded-3xl bg-ink text-white shadow-lift', compact ? 'p-5' : 'p-6 sm:p-8')}>
      <div className={cx('pointer-events-none absolute -top-32 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full blur-[100px] transition-all duration-700', listening ? 'bg-brand-500/60 scale-125' : 'bg-brand-600/35')} />
      <div className="pointer-events-none absolute -right-20 -bottom-24 h-60 w-60 rounded-full bg-violet-600/25 blur-[90px]" />

      {onClose && (
        <button onClick={onClose} className="absolute top-4 right-4 z-10 rounded-lg p-1.5 text-white/40 hover:bg-white/10 hover:text-white cursor-pointer" aria-label="Fermer">
          <X className="h-5 w-5" />
        </button>
      )}

      <div className="relative">
        <div className={cx('flex items-center gap-5', compact ? 'flex-row' : 'flex-col text-center')}>
          {/* mic button */}
          <button
            onClick={listening ? stop : start}
            disabled={busy || !supported}
            aria-label={listening ? 'Arrêter la dictée' : 'Commencer la dictée'}
            className={cx('group relative flex shrink-0 items-center justify-center rounded-full transition disabled:opacity-40 cursor-pointer', compact ? 'h-16 w-16' : 'h-28 w-28 sm:h-32 sm:w-32')}
          >
            {listening && (
              <>
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-rose-500" />
                <span className="absolute inset-0 animate-pulse-ring rounded-full bg-rose-500 [animation-delay:0.8s]" />
              </>
            )}
            <span
              className={cx(
                'relative flex h-full w-full items-center justify-center rounded-full transition-all duration-300 group-active:scale-95',
                listening
                  ? 'bg-gradient-to-br from-rose-500 to-pink-600 shadow-[0_0_50px_-6px_rgb(244_63_94/0.9)]'
                  : 'bg-gradient-to-br from-brand-500 to-violet-600 shadow-[0_0_50px_-8px_rgb(99_102_241/0.9)] group-hover:scale-105',
              )}
            >
              {listening ? <Square className={cx('fill-current', compact ? 'h-5 w-5' : 'h-8 w-8')} /> : <Mic className={compact ? 'h-7 w-7' : 'h-12 w-12 sm:h-14 sm:w-14'} />}
            </span>
          </button>

          <div className={cx('min-w-0', compact ? 'flex-1' : '')}>
            <h2 className={cx('font-display font-bold', compact ? 'text-lg' : 'text-2xl sm:text-3xl')}>
              {listening ? (
                <span className="inline-flex items-center gap-3">
                  Je vous écoute
                  <span className="flex h-5 items-center gap-[3px] text-rose-400">
                    {[0, 1, 2, 3, 4].map((i) => (
                      <span key={i} className="bar" style={{ animationDelay: `${i * 0.12}s` }} />
                    ))}
                  </span>
                </span>
              ) : compact ? (
                'Ajouter à la voix'
              ) : (
                'Décrivez le travail et vos prix'
              )}
            </h2>
            <p className={cx('mt-1 text-slate-400', compact ? 'text-sm' : 'text-sm sm:text-base')}>
              {listening
                ? 'Parlez naturellement. Appuyez sur Générer quand vous avez fini.'
                : compact
                  ? 'Dictez des prestations supplémentaires, elles seront ajoutées au devis.'
                  : supported
                    ? 'Le client, les prestations, les quantités et les prix : FastDevis s’occupe du reste.'
                    : 'Écrivez ou utilisez la dictée du clavier de votre téléphone.'}
            </p>
          </div>
        </div>

        {/* transcript */}
        {(live || typing) && (
          <div className="mt-5 animate-fade-up">
            {typing || !listening ? (
              <textarea
                ref={textRef}
                value={live}
                onChange={(e) => setText(e.target.value)}
                rows={compact ? 3 : 4}
                placeholder="Ex : Pour Mme Martin, remplacement du ballon d’eau chaude 890 euros, déplacement 40 euros…"
                className="w-full resize-none rounded-2xl bg-white/[0.07] p-4 text-[15px] leading-relaxed text-white ring-1 ring-white/10 placeholder:text-slate-500 focus:ring-2 focus:ring-brand-400 focus:outline-none"
              />
            ) : (
              <div className="max-h-48 min-h-24 overflow-y-auto rounded-2xl bg-white/[0.07] p-4 text-[15px] leading-relaxed ring-1 ring-white/10">
                {text}
                {interim && <span className="text-slate-400"> {interim}</span>}
                <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse bg-rose-400" />
              </div>
            )}
          </div>
        )}

        {error && <p className="mt-4 rounded-xl bg-rose-500/15 px-4 py-3 text-sm text-rose-200 ring-1 ring-rose-500/30">{error}</p>}

        {/* actions */}
        <div className={cx('mt-5 flex flex-wrap items-center gap-3', !compact && !live && 'justify-center')}>
          {live.trim() && (
            <button
              onClick={submit}
              disabled={busy}
              className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-white px-6 font-semibold text-ink shadow-lg transition hover:bg-brand-50 disabled:opacity-70 sm:flex-none cursor-pointer"
            >
              {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5 text-brand-600" />}
              {busy ? 'Rédaction du devis…' : compact ? 'Ajouter au devis' : 'Générer le devis'}
            </button>
          )}
          {!typing && (
            <button
              onClick={() => {
                if (listening) stop()
                setTyping(true)
              }} className="inline-flex h-12 items-center gap-2 rounded-xl px-4 text-sm font-medium text-slate-300 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white cursor-pointer">
              <Keyboard className="h-4 w-4" /> Écrire plutôt
            </button>
          )}
          {live.trim() && !listening && !busy && (
            <button onClick={() => setText('')} className="h-12 px-3 text-sm text-slate-400 hover:text-white cursor-pointer">
              Effacer
            </button>
          )}
        </div>

        {!compact && !live && !listening && (
          <div className="mt-7 border-t border-white/10 pt-5">
            <p className="flex items-center justify-center gap-1.5 text-xs font-medium tracking-wide text-slate-500 uppercase">
              <Wand2 className="h-3.5 w-3.5" /> Essayez avec un exemple
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              {EXAMPLES.map((ex, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setText(ex)
                    setTyping(true)
                  }}
                  className="rounded-xl bg-white/[0.05] p-3 text-left text-xs leading-relaxed text-slate-300 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  « {ex.length > 95 ? ex.slice(0, 95) + '…' : ex} »
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
