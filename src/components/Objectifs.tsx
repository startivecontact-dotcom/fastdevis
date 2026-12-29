import { Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { jour, mois, plus } from '../lib/dates.ts'
import { atteint, euros, objectifs } from '../lib/metier.ts'
import { lireNombre } from '../lib/saisie.ts'
import { cree, modifie, un } from '../lib/store.ts'
import type { Objectif } from '../lib/types.ts'
import { Barre, efface, Feuille } from './ui.tsx'

type Genre = 'ca' | 'clients' | 'autre'
const GENRES: { id: Genre; nom: string; aide: string }[] = [
  { id: 'ca', nom: 'Revenus', aide: 'Calculé avec les chiffres du mois de vos projets.' },
  { id: 'clients', nom: 'Clients', aide: 'Calculé avec les chiffres du mois de vos projets.' },
  { id: 'autre', nom: 'Autre chose', aide: 'Vous l’avancez à la main, depuis l’accueil.' },
]

function Fiche({ o, mois: m, ferme }: { o: Objectif | null; mois: string; ferme: () => void }) {
  const [genre, setGenre] = useState<Genre>(o ? (o.data.source ?? 'autre') : 'ca')
  const [title, setTitle] = useState(o?.data.title ?? '')
  const [cible, setCible] = useState(o?.data.cible.toString() ?? '')
  const [fait, setFait] = useState(o?.data.fait.toString() ?? '0')
  const n = lireNombre(cible)
  const g = GENRES.find((x) => x.id === genre)!
  const ok = !!n && n > 0 && (genre !== 'autre' || !!title.trim())
  const envoie = (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    const d = { title: genre === 'autre' ? title.trim() : g.nom, cible: n!, source: genre === 'autre' ? null : genre, fait: Math.max(0, lireNombre(fait) ?? 0), mois: m }
    if (o) modifie(o, d)
    else cree('objectif', d)
    ferme()
  }
  return (
    <Feuille titre={o ? 'Modifier l’objectif' : 'Nouvel objectif'} ferme={ferme} centre>
      <form className="formulaire" onSubmit={envoie}>
        <div className="choix">{GENRES.map((x) => <button key={x.id} type="button" className="puce" aria-pressed={genre === x.id} onClick={() => setGenre(x.id)}>{x.nom}</button>)}</div>
        <p className="aide">{g.aide}</p>
        {genre === 'autre' && <label>Objectif<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Appeler des restaurants" maxLength={80} required /></label>}
        <div className="cote">
          <label>{genre === 'ca' ? 'À atteindre en €' : 'À atteindre'}<input value={cible} onChange={(e) => setCible(e.target.value)} inputMode="decimal" maxLength={12} required /></label>
          {genre === 'autre' && <label>Déjà fait<input value={fait} onChange={(e) => setFait(e.target.value)} inputMode="decimal" maxLength={12} /></label>}
        </div>
        <button className="btn large" disabled={!ok}>{o ? 'Enregistrer' : 'Ajouter l’objectif'}</button>
        {o && <button type="button" className="btn blanc danger large" onClick={() => { ferme(); efface(o, 'Objectif supprimé') }}><Trash2 size={15} /> Supprimer</button>}
      </form>
    </Feuille>
  )
}

export function Objectifs() {
  const [ouvert, setOuvert] = useState<string | null>(null)
  const m = jour().slice(0, 7)
  const l = objectifs(m)
  const avant = objectifs(plus(`${m}-01`, -1).slice(0, 7))
  const montre = (o: Objectif, n: number) => (o.data.source === 'ca' ? euros(n) : n.toLocaleString('fr-FR'))
  return (
    <section className="carte">
      <div className="titre-carte"><h2>Objectifs <span>{mois(`${m}-01`).split(' ')[0].toLowerCase()}</span></h2><button className="icone" onClick={() => setOuvert('neuf')} aria-label="Nouvel objectif"><Plus size={17} /></button></div>
      {l.length ? (
        <ul className="petite-liste">
          {l.map((o) => {
            const n = atteint(o)
            return (
              <li key={o.id} className="objectif">
                <button onClick={() => setOuvert(o.id)}><span><b>{o.data.title}</b><small>{montre(o, n)} sur {montre(o, o.data.cible)}</small></span><Barre part={Math.min(1, n / o.data.cible)} /></button>
                {!o.data.source && <button className="btn doux mini" onClick={() => modifie(o, { fait: o.data.fait + 1 })} aria-label={`Ajouter 1 à « ${o.data.title} »`}>+1</button>}
              </li>
            )
          })}
        </ul>
      ) : avant.length ? (
        <button className="btn doux large" onClick={() => avant.forEach((o) => cree('objectif', { ...o.data, mois: m, fait: 0 }))}>Reprendre ceux du mois dernier</button>
      ) : (
        <button className="btn doux large" onClick={() => setOuvert('neuf')}>Fixer un objectif</button>
      )}
      {ouvert && <Fiche key={ouvert} o={un('objectif', ouvert)} mois={m} ferme={() => setOuvert(null)} />}
    </section>
  )
}
