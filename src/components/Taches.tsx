import { Ban, CheckCircle2, Eye, Flag, ListTree, MessageCircle, Plus, Repeat2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { proche } from '../lib/dates.ts'
import { creeTache, etapes, membres, messages, nom, ordre, projets, statut } from '../lib/metier.ts'
import { lire } from '../lib/saisie.ts'
import { modifie, session, un } from '../lib/store.ts'
import { PRIORITES, STATUTS, type Data, type Status, type Tache } from '../lib/types.ts'
import { ouvreTache } from '../lib/ui-etat.ts'
import { Avatars, Coche, Echeance, Etiquette, Vide } from './ui.tsx'

function Infos({ t, projet }: { t: Tache; projet?: boolean }) {
  const sous = etapes(t.id)
  const com = messages(t.id).length
  const rien = !(projet && t.data.projet) && !t.data.due && !sous.length && !com && !t.data.block && !t.data.prio && !t.data.repeat && !t.data.tags?.length && !t.data.client
  if (rien) return null
  return (
    <span className="infos">
      {t.data.block && (
        <span className="bloque">
          <Ban size={12} aria-hidden /> Bloquée
        </span>
      )}
      {t.data.prio > 0 && (
        <span className={`prio p${t.data.prio}`}>
          <Flag size={12} aria-hidden /> {PRIORITES[t.data.prio]}
        </span>
      )}
      <Echeance d={t.data.due} fini={t.data.status === 'fait'} />
      {t.data.repeat && <Repeat2 size={13} aria-label="Se répète" />}
      {t.data.client && <Eye size={13} aria-label="Visible par le client" />}
      {projet && <Etiquette id={t.data.projet} />}
      {sous.length > 0 && (
        <span className="mini-info">
          <ListTree size={12} aria-hidden /> {sous.filter((s) => s.data.done).length}/{sous.length}
        </span>
      )}
      {com > 0 && (
        <span className="mini-info">
          <MessageCircle size={12} aria-hidden /> {com}
        </span>
      )}
      {t.data.tags?.map((x) => <span key={x} className="tag">{x}</span>)}
    </span>
  )
}

export function Ligne({ t, projet = true }: { t: Tache; projet?: boolean }) {
  return (
    <li className={`ligne${t.data.status === 'fait' ? ' finie' : ''}`}>
      <Coche t={t} />
      <button className="ligne-corps" onClick={() => ouvreTache(t.id)}>
        <span className="ligne-titre">{t.data.title}</span>
        <Infos t={t} projet={projet} />
      </button>
      <Avatars ids={t.data.who} />
    </li>
  )
}
export const Lignes = ({ l, projet }: { l: Tache[]; projet?: boolean }) => (
  <ul className="lignes">
    {l.map((t) => (
      <Ligne key={t.id} t={t} projet={projet} />
    ))}
  </ul>
)

/** Une ligne pour tout dire : « Appeler Léa demain !urgent @karim ». */
export function Ajout({ defaut, place = 'Ajouter une tâche', focus, fait }: { defaut?: Partial<Data['tache']>; place?: string; focus?: boolean; fait?: () => void }) {
  const [v, setV] = useState('')
  const noms = membres().map((m) => ({ id: m.id, name: m.data.name }))
  const p = lire(v, noms, defaut?.projet ? [] : projets().map((x) => ({ id: x.id, name: x.data.name })))
  const envoie = (e: FormEvent) => {
    e.preventDefault()
    if (!p.title) return
    creeTache({
      ...defaut,
      title: p.title.charAt(0).toUpperCase() + p.title.slice(1),
      due: p.due ?? defaut?.due ?? null,
      prio: p.prio || defaut?.prio || 0,
      who: p.who.length ? p.who : (defaut?.who ?? []),
      projet: p.projet ?? defaut?.projet ?? null,
    })
    setV('')
    fait?.()
  }
  const compris = [p.due && proche(p.due), p.prio && PRIORITES[p.prio], ...p.who.map(nom), p.projet && un('projet', p.projet)?.data.name].filter(Boolean)
  return (
    <form className="ajout" onSubmit={envoie}>
      <Plus size={18} aria-hidden />
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={place} aria-label={place} autoFocus={focus} maxLength={300} enterKeyHint="done" />
      {v.trim() && (
        <button className="btn mini" disabled={!p.title}>
          Ajouter
        </button>
      )}
      {compris.length > 0 && (
        <p className="compris" aria-live="polite">
          {compris.map((c, i) => <span key={i}>{c}</span>)}
        </p>
      )}
    </form>
  )
}

const PAGE = 30

export function Tableau({ l, projet }: { l: Tache[]; projet: string }) {
  const [survol, setSurvol] = useState<string | null>(null)
  const [tire, setTire] = useState<string | null>(null)
  const [plus, setPlus] = useState(PAGE)

  const depose = (s: Status, avant?: Tache) => {
    const t = un('tache', tire)
    setSurvol(null)
    setTire(null)
    if (!t || t.id === avant?.id) return
    const col = colonne(s).filter((x) => x.id !== t.id)
    const i = avant ? col.findIndex((x) => x.id === avant.id) : col.length
    const a = col[i - 1]?.data.pos
    const b = col[i]?.data.pos
    const pos = a === undefined ? (b === undefined ? t.data.pos : b - 1000) : b === undefined ? a + 1000 : (a + b) / 2
    if (pos !== t.data.pos) modifie(t, { pos })
    statut(un('tache', t.id)!, s)
  }
  const colonne = (s: Status) =>
    l.filter((t) => t.data.status === s).sort((a, b) => (s === 'fait' ? (b.data.doneAt ?? 0) - (a.data.doneAt ?? 0) : a.data.pos - b.data.pos))

  return (
    <div className="tableau">
      {STATUTS.map((s) => {
        const c = colonne(s.id)
        const vus = s.id === 'fait' ? c.slice(0, plus) : c
        return (
          <section
            key={s.id}
            className={survol === s.id ? 'survol' : ''}
            aria-label={s.nom}
            onDragOver={(e) => { e.preventDefault(); setSurvol(s.id) }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSurvol(null)}
            onDrop={(e) => { e.preventDefault(); depose(s.id) }}
          >
            <h3>
              <i className={`point-statut ${s.id}`} /> {s.nom} <span>{c.length}</span>
            </h3>
            <ul>
              {vus.map((t) => (
                <li
                  key={t.id}
                  className={`carte-tache${tire === t.id ? ' tiree' : ''}${s.id === 'fait' ? ' finie' : ''}`}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', t.data.title); setTire(t.id) }}
                  onDragEnd={() => { setTire(null); setSurvol(null) }}
                  onDrop={(e) => { e.preventDefault(); e.stopPropagation(); depose(s.id, t) }}
                >
                  <Coche t={t} />
                  <button className="ligne-corps" onClick={() => ouvreTache(t.id)}>
                    <span className="ligne-titre">{t.data.title}</span>
                    <Infos t={t} />
                  </button>
                  <Avatars ids={t.data.who} />
                </li>
              ))}
            </ul>
            {c.length > vus.length && (
              <button className="btn doux mini" onClick={() => setPlus(plus + PAGE)}>
                Voir plus
              </button>
            )}
            {s.id !== 'fait' && <Ajout defaut={{ projet, status: s.id, who: s.id === 'en-cours' ? [session().moi] : [] }} place="Ajouter" />}
          </section>
        )
      })}
    </div>
  )
}

export function Listes({ l }: { l: Tache[] }) {
  const [plus, setPlus] = useState(PAGE)
  const groupes = STATUTS.map((s) => ({ ...s, l: l.filter((t) => t.data.status === s.id) })).filter((g) => g.l.length)
  if (!groupes.length) return <Vide icone={<CheckCircle2 />} titre="Aucune tâche ici" />
  // Ce qui avance d'abord, ce qui est fini en dernier.
  const rang: Status[] = ['a-valider', 'en-cours', 'a-faire', 'fait']
  groupes.sort((a, b) => rang.indexOf(a.id) - rang.indexOf(b.id))
  return (
    <div className="groupes">
      {groupes.map((g) => {
        const tri = g.id === 'fait' ? g.l.sort((a, b) => (b.data.doneAt ?? 0) - (a.data.doneAt ?? 0)) : g.l.sort(ordre)
        const vus = g.id === 'fait' ? tri.slice(0, plus) : tri
        return (
          <details key={g.id} open={g.id !== 'fait'}>
            <summary>
              <i className={`point-statut ${g.id}`} /> {g.nom} <span>{g.l.length}</span>
            </summary>
            <Lignes l={vus} projet={false} />
            {tri.length > vus.length && (
              <button className="btn doux mini" onClick={() => setPlus(plus + PAGE)}>
                Voir plus
              </button>
            )}
          </details>
        )
      })}
    </div>
  )
}
