import { Play, Square, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { jour, mois, proche } from '../lib/dates.ts'
import { arrete, chrono, demarre, duree, euros, minutes, nom, somme, tempsDuProjet } from '../lib/metier.ts'
import { lireDuree } from '../lib/saisie.ts'
import { cree, liste, session, un } from '../lib/store.ts'
import type { Projet, Tache } from '../lib/types.ts'
import { dis, ouvreTache } from '../lib/ui-etat.ts'
import { Avatar, efface } from './ui.tsx'
import { temps } from './Voix.tsx'

/** Redessine à chaque seconde (ou minute) tant que quelque chose tourne. */
function useTic(actif: boolean, ms: number) {
  const [, set] = useState(0)
  useEffect(() => {
    if (!actif) return
    const i = setInterval(() => set((n) => n + 1), ms)
    return () => clearInterval(i)
  }, [actif, ms])
}
const stop = () => {
  const n = arrete()
  dis(n > 600 ? `${duree(n)} notés. Si le chronomètre est resté allumé, corrigez dans la tâche.` : `${duree(n)} notés`)
}

/** Rappel visible partout tant que le chronomètre tourne. */
export function Chrono() {
  const c = chrono()
  useTic(!!c, 1000)
  if (!c) return null
  const t = un('tache', c.data.tache)
  return (
    <span className="chrono">
      <button onClick={() => t && ouvreTache(t.id)} title={t?.data.title}><i className="bat" /><time>{temps(Math.max(0, (Date.now() - c.data.debut!) / 1000))}</time></button>
      <button className="arret" onClick={stop} aria-label="Arrêter le chronomètre"><Square size={12} fill="currentColor" /></button>
    </span>
  )
}

export function TempsTache({ t }: { t: Tache }) {
  const { moi } = session()
  const [v, setV] = useState('')
  const l = liste('temps').filter((x) => x.data.tache === t.id).sort((a, b) => b.at - a.at)
  const tourne = l.find((x) => x.data.debut && x.data.who === moi)
  useTic(l.some((x) => x.data.debut), 20_000)
  return (
    <>
      <h3>Temps passé {l.length > 0 && <span>{duree(somme(l))}</span>}</h3>
      <div className="temps-saisie">
        {tourne ? <button className="btn mini" onClick={stop}><Square size={13} fill="currentColor" /> Arrêter</button> : <button className="btn doux mini" onClick={() => demarre(t)}><Play size={14} /> Démarrer</button>}
        <form onSubmit={(e) => {
          e.preventDefault()
          const min = lireDuree(v)
          if (!min) return dis('Écrivez une durée, par exemple 45 ou 1h30.', { ton: 'erreur' })
          cree('temps', { who: moi, date: jour(), min, tache: t.id, projet: t.data.projet ?? null })
          setV('')
        }}>
          <input value={v} onChange={(e) => setV(e.target.value)} placeholder="ou notez 1h30" aria-label="Ajouter une durée" maxLength={12} enterKeyHint="done" />
        </form>
      </div>
      {l.length > 0 && (
        <ul className="temps-liste">
          {l.slice(0, 20).map((x) => (
            <li key={x.id}>
              <Avatar id={x.data.who} petit /><span>{nom(x.data.who)}</span><small>{proche(x.data.date)}</small><b>{x.data.debut ? 'En cours' : duree(minutes(x))}</b>
              {x.data.who === moi ? <button className="icone discret" onClick={() => efface(x, 'Temps supprimé')} aria-label={`Supprimer ${duree(minutes(x))}`}><X size={14} /></button> : <i />}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

export function TempsProjet({ p }: { p: Projet }) {
  const m = jour().slice(0, 7)
  const tout = tempsDuProjet(p.id)
  if (!tout.length) return null
  const l = tout.filter((t) => t.data.date.startsWith(m))
  const min = somme(l)
  const gagne = Number(p.data[`k/${m}/ca`] ?? 0) - Number(p.data[`k/${m}/frais`] ?? 0)
  const qui = [...new Set(l.map((t) => t.data.who))].map((id) => ({ id, n: somme(l.filter((t) => t.data.who === id)) })).sort((a, b) => b.n - a.n)
  return (
    <section className="carte">
      <h2>Temps passé <span>{mois(`${m}-01`).split(' ')[0].toLowerCase()}</span></h2>
      <p className="gros">{duree(min)}</p>
      {qui.length > 0 && <ul className="temps-liste">{qui.map((x) => <li key={x.id}><Avatar id={x.id} petit /><span>{nom(x.id)}</span><b>{duree(x.n)}</b></li>)}</ul>}
      {gagne > 0 && min >= 30 ? <p className="aide">Soit <b>{euros(Math.round((gagne / min) * 60))} de l’heure</b> après les frais.</p> : <p className="aide">Remplissez les chiffres du mois pour voir ce que rapporte une heure.</p>}
      <p className="aide">Depuis le début : {duree(somme(tout))}.</p>
    </section>
  )
}
