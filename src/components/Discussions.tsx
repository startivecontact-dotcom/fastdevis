import { ChevronLeft, Users } from 'lucide-react'
import { ilya } from '../lib/dates.ts'
import { messages, nom, nonLus, projets } from '../lib/metier.ts'
import { session, un } from '../lib/store.ts'
import { Fil } from './Discussion.tsx'
import { Disque } from './ui.tsx'

export function Discussions({ canal }: { canal?: string }) {
  const canaux = [{ id: 'equipe', nom: 'Toute l’équipe', p: null }, ...projets().map((p) => ({ id: p.id, nom: p.data.name, p }))]
    .map((c) => ({ ...c, dernier: messages(c.id).at(-1), n: nonLus(c.id) }))
    .sort((a, b) => (b.dernier?.at ?? 0) - (a.dernier?.at ?? 0))
  const large = matchMedia('(min-width: 861px)').matches
  const ouvert = canaux.find((c) => c.id === canal) ?? (large ? canaux[0] : null)
  return (
    <div className={`discussions${canal ? ' ouverte' : ''}`}>
      <section className="canaux carte">
        <h1>Discussions</h1>
        <ul>
          {canaux.map((c) => (
            <li key={c.id}>
              <a href={`#/discussions/${c.id}`} aria-current={ouvert?.id === c.id ? 'page' : undefined}>
                {c.p ? <Disque p={c.p} /> : <span className="disque t0"><Users size={16} /></span>}
                <span>
                  <b>{c.nom}</b>
                  <small>{c.dernier ? `${c.dernier.by === session().moi ? 'Vous' : nom(c.dernier.by)} : ${c.dernier.data.text || 'fichier'}` : 'Aucun message'}</small>
                </span>
                {c.n > 0 ? <span className="compteur">{c.n}</span> : c.dernier && <time>{ilya(c.dernier.at).replace('il y a ', '').replace(/ à .*/, '')}</time>}
              </a>
            </li>
          ))}
        </ul>
      </section>
      {ouvert && (
        <section className="carte sans conversation">
          <header>
            <a className="icone retour" href="#/discussions" aria-label="Retour aux discussions"><ChevronLeft size={20} /></a>
            <b>{ouvert.nom}</b>
            {un('projet', ouvert.id) && <a className="btn doux mini" href={`#/projet/${ouvert.id}`}>Voir le projet</a>}
          </header>
          <Fil key={ouvert.id} canal={ouvert.id} />
        </section>
      )}
    </div>
  )
}
