import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { grille, heure, jour, long, mois } from '../lib/dates.ts'
import { aVenir, ordre, points } from '../lib/metier.ts'
import { liste, modifie, session, un } from '../lib/store.ts'
import { ouvreTache, suis } from '../lib/ui-etat.ts'
import { ListePoints } from './Projets.tsx'
import { Ajout, Lignes } from './Taches.tsx'
import { Segments } from './ui.tsx'

export function Agenda({ planifie }: { planifie: (date?: string) => void }) {
  const today = jour()
  const [m, setM] = useState(today.slice(0, 7))
  const [choisi, setChoisi] = useState(today)
  const [qui, setQui] = useState<'tous' | 'moi'>('tous')
  const bouge = (n: number) => { const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1); setM(jour(d).slice(0, 7)) }
  const taches = liste('tache').filter((t) => t.data.due && (qui === 'tous' || t.data.who.includes(session().moi)) && !un('projet', t.data.projet)?.data.archived).sort(ordre)
  const pts = points()
  const du = (d: string) => ({ t: taches.filter((x) => x.data.due === d), p: pts.filter((x) => x.data.date.startsWith(d)) })
  const sel = du(choisi)
  return (
    <>
      <div className="titre-page">
        <h1>Agenda</h1>
        <Segments nom="Afficher" valeur={qui} pose={setQui} options={[{ id: 'tous', nom: 'Toute l’équipe' }, { id: 'moi', nom: 'Moi' }]} />
        <button className="btn" onClick={() => planifie(choisi)}><CalendarPlus size={16} /> Planifier un point</button>
      </div>
      <div className="deux">
        <section className="carte calendrier">
          <div className="titre-carte">
            <h2>{mois(`${m}-01`)}</h2>
            {m !== today.slice(0, 7) && <button className="btn doux mini" onClick={() => { setM(today.slice(0, 7)); setChoisi(today) }}>Aujourd’hui</button>}
            <button className="icone rond-b" onClick={() => bouge(-1)} aria-label="Mois précédent"><ChevronLeft size={17} /></button>
            <button className="icone rond-b" onClick={() => bouge(1)} aria-label="Mois suivant"><ChevronRight size={17} /></button>
          </div>
          <div className="semaine" aria-hidden>{['lu', 'ma', 'me', 'je', 've', 'sa', 'di'].map((d) => <span key={d}>{d}</span>)}</div>
          <div className="jours">
            {grille(`${m}-01`).map((d) => {
              const c = du(d)
              const n = c.t.length + c.p.length
              return (
                <div
                  key={d}
                  className={`case${d.slice(0, 7) !== m ? ' hors' : ''}${d === today ? ' auj' : ''}${d === choisi ? ' choisi' : ''}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => { e.preventDefault(); const t = un('tache', e.dataTransfer.getData('application/x-tache')); if (t) modifie(t, { due: d }) }}
                >
                  <button className="num" onClick={() => setChoisi(d)} aria-pressed={d === choisi} aria-label={`${long(d)}${n ? `, ${n} élément${n > 1 ? 's' : ''}` : ''}`}>{Number(d.slice(8))}</button>
                  <div className="case-contenu">
                    {c.p.slice(0, 2).map((p) => <button key={p.id} className="ev p" onClick={() => suis(`point/${p.id}`)}>{heure(p.data.date)} {p.data.title}</button>)}
                    {c.t.slice(0, Math.max(1, 3 - c.p.length)).map((t) => (
                      <button key={t.id} className={`ev t${un('projet', t.data.projet)?.data.color ?? 0}${t.data.status === 'fait' ? ' finie' : ''}`} draggable onDragStart={(e) => e.dataTransfer.setData('application/x-tache', t.id)} onClick={() => ouvreTache(t.id)}>{t.data.title}</button>
                    ))}
                    {n > 3 && <button className="plus-ev" onClick={() => setChoisi(d)}>+{n - 3}</button>}
                  </div>
                  <span className="points-j" aria-hidden>{[...c.p.map(() => 'p'), ...c.t.map((t) => `t${un('projet', t.data.projet)?.data.color ?? 0}`)].slice(0, 3).map((k, i) => <i key={i} className={k} />)}</span>
                </div>
              )
            })}
          </div>
        </section>
        <aside className="pile-v">
          <section className="carte">
            <h2>{long(choisi)}</h2>
            {sel.p.map((p) => <button key={p.id} className="prochain" onClick={() => suis(`point/${p.id}`)}><span className="rond">{heure(p.data.date)}</span><span><b>{p.data.title}</b><small>{p.data.duree} min</small></span></button>)}
            <Lignes l={sel.t} />
            {!sel.t.length && !sel.p.length && <p className="aide">Rien de prévu ce jour-là.</p>}
            <Ajout key={choisi} defaut={{ due: choisi, who: qui === 'moi' ? [session().moi] : [] }} />
          </section>
          {aVenir().length > 0 && <ListePoints />}
        </aside>
      </div>
    </>
  )
}
