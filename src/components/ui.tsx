import { Check, Handshake, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { ecart, jour, proche } from '../lib/dates.ts'
import { membres, statut } from '../lib/metier.ts'
import { restaure, supprime, un } from '../lib/store.ts'
import type { Kind, Projet, Tache } from '../lib/types.ts'
import { dis } from '../lib/ui-etat.ts'

export const initiales = (n: string) => n.split(/[\s-]+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()

export function Avatar({ id, petit }: { id: string; petit?: boolean }) {
  const m = un('membre', id)
  if (id === 'client') return <span className={`avatar du-client${petit ? ' petit' : ''}`} title="Le client" role="img" aria-label="Le client"><Handshake size={petit ? 13 : 17} /></span>
  const n = m?.data.name ?? '?'
  return (
    <span className={`avatar t${m?.data.color ?? 0}${petit ? ' petit' : ''}`} title={n} role="img" aria-label={n}>
      {initiales(n)}
    </span>
  )
}
export const Avatars = ({ ids }: { ids: string[] }) =>
  ids.length ? (
    <span className="avatars">
      {ids.slice(0, 3).map((i) => (
        <Avatar key={i} id={i} petit />
      ))}
      {ids.length > 3 && <span className="avatar petit reste">+{ids.length - 3}</span>}
    </span>
  ) : null

export const Disque = ({ p, grand }: { p: Projet; grand?: boolean }) => (
  <span className={`disque t${p.data.color}${grand ? ' grand' : ''}`} aria-hidden>
    {initiales(p.data.name).slice(0, 1)}
  </span>
)
export const Etiquette = ({ id }: { id?: string | null }) => {
  const p = un('projet', id)
  return p ? (
    <span className="etiquette">
      <i className={`pastille t${p.data.color}`} />
      {p.data.name}
    </span>
  ) : null
}

export function Echeance({ d, fini }: { d?: string | null; fini?: boolean }) {
  if (!d) return null
  const n = ecart(jour(), d)
  return <span className={`echeance${!fini && n < 0 ? ' retard' : !fini && n === 0 ? ' jour' : ''}`}>{proche(d)}</span>
}

export function Coche({ t }: { t: Tache }) {
  const fini = t.data.status === 'fait'
  return (
    <button
      className={`coche${fini ? ' oui' : ''} ${t.data.status}`}
      role="checkbox"
      aria-checked={fini}
      aria-label={fini ? `Rouvrir « ${t.data.title} »` : `Terminer « ${t.data.title} »`}
      onClick={(e) => {
        e.stopPropagation()
        const avant = t.data.status
        statut(t, fini ? 'a-faire' : 'fait')
        if (!fini)
          dis(t.data.repeat ? 'Terminé, la prochaine est prête' : 'Terminé', {
            action: { nom: 'Annuler', fait: () => { const x = un('tache', t.id); if (x) statut(x, avant) } },
          })
      }}
    >
      <Check size={14} strokeWidth={3} aria-hidden />
    </button>
  )
}

export const Vide = ({ icone, titre, children }: { icone: ReactNode; titre: string; children?: ReactNode }) => (
  <div className="vide">
    <span className="rond">{icone}</span>
    <b>{titre}</b>
    {children}
  </div>
)

/** Panneau à droite sur ordinateur, feuille qui monte du bas sur téléphone. */
export function Feuille({ titre, ferme, children, centre, pied }: { titre: string; ferme: () => void; children: ReactNode; centre?: boolean; pied?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={centre ? 'feuille centre' : 'feuille'}
      aria-label={titre}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        ferme()
      }}
      onMouseDown={(e) => e.target === e.currentTarget && ferme()}
    >
      <div className="feuille-corps">
        <header>
          <h2 tabIndex={-1} autoFocus>{titre}</h2>
          <button className="icone" onClick={ferme} aria-label="Fermer">
            <X size={18} />
          </button>
        </header>
        <div className="feuille-contenu">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </dialog>
  )
}

/** Zone de texte qui grandit avec son contenu. */
export function Zone({ value, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const e = ref.current!
    e.style.height = 'auto'
    e.style.height = `${e.scrollHeight + 2}px`
  }, [value])
  return <textarea ref={ref} rows={1} value={value} {...p} />
}

/** Champ enregistré tout seul, sans être écrasé pendant qu'on écrit. */
export function Champ({ valeur, pose, ligne, ...p }: { valeur: string; pose: (v: string) => void; ligne?: boolean; placeholder?: string; className?: string; 'aria-label': string; maxLength?: number; type?: string }) {
  const [local, setLocal] = useState<string | null>(null)
  const garde = useRef({ minuteur: 0, valeur: null as string | null, pose })
  garde.current.pose = pose
  const envoie = () => {
    const g = garde.current
    clearTimeout(g.minuteur)
    if (g.valeur !== null) g.pose(g.valeur)
    g.valeur = null
  }
  useEffect(() => envoie, [])
  const change = (v: string) => {
    setLocal(v)
    const g = garde.current
    g.valeur = v
    clearTimeout(g.minuteur)
    g.minuteur = window.setTimeout(envoie, 700)
  }
  const fin = () => {
    envoie()
    setLocal(null)
  }
  const v = local ?? valeur
  return ligne ? (
    <input {...p} value={v} onChange={(e) => change(e.target.value)} onBlur={fin} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
  ) : (
    <Zone {...p} value={v} onChange={(e) => change(e.target.value)} onBlur={fin} />
  )
}

export function Personnes({ ids, pose }: { ids: string[]; pose: (v: string[]) => void }) {
  return (
    <div className="choix" role="group" aria-label="Personnes">
      {membres().map((m) => {
        const oui = ids.includes(m.id)
        return (
          <button key={m.id} type="button" className="puce" aria-pressed={oui} onClick={() => pose(oui ? ids.filter((x) => x !== m.id) : [...ids, m.id])}>
            <Avatar id={m.id} petit />
            {m.data.name}
          </button>
        )
      })}
    </div>
  )
}

export function Segments<T extends string>({ valeur, pose, options, nom }: { valeur: T; pose: (v: T) => void; options: { id: T; nom: ReactNode }[]; nom: string }) {
  return (
    <div className="segments" role="group" aria-label={nom}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === valeur} onClick={() => pose(o.id)}>
          {o.nom}
        </button>
      ))}
    </div>
  )
}

export const Barre = ({ part }: { part: number }) => (
  <span className="barre" role="progressbar" aria-valuenow={Math.round(part * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Avancement">
    <i style={{ width: `${part * 100}%` }} />
  </span>
)

export function efface(i: { id: string; kind: Kind }, texte: string) {
  supprime(i)
  dis(texte, { action: { nom: 'Annuler', fait: () => restaure(i) } })
}
