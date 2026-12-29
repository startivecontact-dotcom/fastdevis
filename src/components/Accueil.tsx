import { ArrowRight, Ban, CalendarClock, ChevronRight, Handshake, Sparkles, Sun } from 'lucide-react'
import { capital, heure, ilya, jour, long, plus, proche } from '../lib/dates.ts'
import { activite, avancement, aRelancer, aVenir, euros, membres, nom, ordre, ouvertes, projets } from '../lib/metier.ts'
import { session, un } from '../lib/store.ts'
import { CLIENTS, type Tache } from '../lib/types.ts'
import { ouvreTache, suis } from '../lib/ui-etat.ts'
import { Ajout, Lignes } from './Taches.tsx'
import { Objectifs } from './Objectifs.tsx'
import { Avatar, Barre, Disque, Vide } from './ui.tsx'

const pluriel = (n: number, s: string) => `${n} ${s}${n > 1 ? 's' : ''}`

export function Accueil({ nouveau, planifie }: { nouveau: () => void; planifie: () => void }) {
  const { moi } = session()
  const today = jour()
  const l = ouvertes().sort(ordre)
  const miennes = l.filter((t) => t.data.who.includes(moi))
  const retard = miennes.filter((t) => t.data.due && t.data.due < today)
  const auj = miennes.filter((t) => t.data.due === today)
  const cours = miennes.filter((t) => t.data.status === 'en-cours' && (!t.data.due || t.data.due > today))
  const semaine = miennes.filter((t) => t.data.due && t.data.due > today && t.data.due <= plus(today, 7) && t.data.status !== 'en-cours')
  const reste = miennes.filter((t) => ![retard, auj, cours, semaine].some((g) => g.includes(t)))
  const libres = l.filter((t) => !t.data.who.length && t.data.prio > 0).slice(0, 5)
  const bloque = l.filter((t) => t.data.block)
  const valider = l.filter((t) => t.data.status === 'a-valider' && !t.data.who.includes(moi))
  const relances = aRelancer()
  const point = aVenir().find((p) => p.data.date.slice(0, 10) >= today)
  const recent = activite().slice(0, 7)
  const h = new Date().getHours()

  const phrase = [auj.length && `${pluriel(auj.length, 'tâche')} pour aujourd’hui`, retard.length && `${retard.length} en retard`].filter(Boolean).join(', ')
  const bloc = (titre: string, t: Tache[]) =>
    t.length > 0 && (
      <section className="carte" key={titre}>
        <h2>{titre} <span>{t.length}</span></h2>
        <Lignes l={t} />
      </section>
    )
  const suite = retard[0] ?? auj[0] ?? cours[0]

  return (
    <div className="deux">
      <div className="pile-v">
        <section className="hero">
          <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden><path d="M250 205 C 330 90, 430 190, 610 40" /></svg>
          <p>{long(today)}</p>
          <h1>{h < 18 && h > 4 ? 'Bonjour' : 'Bonsoir'} {nom(moi)}, <em>{phrase || 'rien d’urgent'}</em></h1>
          {suite && (
            <button className="btn-rond" onClick={() => ouvreTache(suite.id)}>
              <span>{suite.data.status === 'en-cours' ? 'Reprendre' : 'Commencer par'} : {suite.data.title}</span>
              <i><ArrowRight size={16} /></i>
            </button>
          )}
        </section>
        <Ajout defaut={{ who: [moi] }} place="Ajouter une tâche pour moi" />
        {!projets().length && (
          <section className="carte">
            <Vide icone={<Sparkles />} titre="Créez votre premier projet">
              <p>Choisissez un modèle : les premières tâches sont déjà prêtes.</p>
              <button className="btn" onClick={nouveau}>Nouveau projet</button>
            </Vide>
          </section>
        )}
        {bloc('En retard', retard)}
        {bloc('Aujourd’hui', auj)}
        {bloc('En cours', cours)}
        {bloc('Cette semaine', semaine)}
        {bloc('À valider', valider)}
        {bloc('Importantes, sans personne', libres)}
        {!miennes.length && projets().length > 0 && (
          <section className="carte">
            <Vide icone={<Sun />} titre="Rien ne vous attend">
              <p>Les tâches qu’on vous confie apparaîtront ici.</p>
            </Vide>
          </section>
        )}
        {reste.length > 0 && (
          <details className="carte plie">
            <summary>Plus tard <span>{reste.length}</span></summary>
            <Lignes l={reste} />
          </details>
        )}
      </div>
      <aside className="pile-v">
        <section className="carte">
          <h2>Prochain point</h2>
          {point ? (
            <button className="prochain" onClick={() => suis(`point/${point.id}`)}>
              <span className="rond"><CalendarClock size={18} /></span>
              <span><b>{point.data.title}</b><small>{proche(point.data.date)} à {heure(point.data.date)}{point.data.projet ? ` · ${un('projet', point.data.projet)?.data.name ?? ''}` : ''}</small></span>
              <ChevronRight size={16} aria-hidden />
            </button>
          ) : (
            <>
              <p className="aide">Aucun point prévu.</p>
              <button className="btn doux large" onClick={planifie}>Planifier un point</button>
            </>
          )}
        </section>
        {bloque.length > 0 && (
          <section className="carte alerte">
            <h2><Ban size={16} aria-hidden /> Ça bloque <span>{bloque.length}</span></h2>
            <ul className="petite-liste">
              {bloque.slice(0, 5).map((t) => (
                <li key={t.id}><button onClick={() => ouvreTache(t.id)}><b>{t.data.title}</b><small>{t.data.block}</small></button></li>
              ))}
            </ul>
          </section>
        )}
        {relances.length > 0 && (
          <section className="carte">
            <h2><Handshake size={16} aria-hidden /> Clients à relancer <span>{relances.length}</span></h2>
            <ul className="petite-liste">
              {relances.slice(0, 5).map((c) => <li key={c.id}><button onClick={() => suis(`clients/${c.id}`)}><b>{c.data.name}</b><small>{[CLIENTS.find((s) => s.id === c.data.etat)!.nom, c.data.montant && euros(c.data.montant)].filter(Boolean).join(' · ')}</small></button></li>)}
            </ul>
          </section>
        )}
        {projets().length > 0 && <Objectifs />}
        {projets().length > 0 && (
          <section className="carte">
            <h2>Les projets</h2>
            <ul className="petite-liste">
              {projets().filter((p) => p.data.stage !== 'pause').slice(0, 6).map((p) => {
                const a = avancement(p.id)
                return (
                  <li key={p.id}>
                    <button className="projet-ligne" onClick={() => suis(`projet/${p.id}`)}>
                      <Disque p={p} />
                      <span><b>{p.data.name}</b><Barre part={a.part} /></span>
                      <small>{a.fait}/{a.total}</small>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {recent.length > 0 && membres().length > 0 && (
          <section className="carte">
            <h2>Dernières nouvelles</h2>
            <Nouvelles l={recent} />
          </section>
        )}
      </aside>
    </div>
  )
}

export const Nouvelles = ({ l }: { l: ReturnType<typeof activite> }) => (
  <ul className="nouvelles">
    {l.map((t) => (
      <li key={t.id}>
        <Avatar id={t.by} petit />
        <button onClick={() => suis(t.lien)}>{nom(t.by)} {t.verbe} <b>{t.quoi}</b><small>{capital(ilya(t.at))}</small></button>
      </li>
    ))}
  </ul>
)
