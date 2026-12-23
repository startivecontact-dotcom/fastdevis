import { ArrowLeft, Footprints, Smartphone } from 'lucide-react'
import type { LineBadge } from '../../server/types.ts'
import { hour, shortDest } from '../lib/live.ts'
import { lineName, type Line } from '../lib/network.ts'
import { dansApp } from '../lib/natif.ts'
import { back, go } from '../lib/route.ts'
import { arreter, corrige, lienWidget, surAndroid, useApercu, useSuivi } from '../lib/suivi.ts'
import { boarding } from '../lib/trips.ts'
import type { Suivi, Vue } from '../widget/suivi.js'
import { Bullet } from './Bullet.tsx'

const asLine = (l: LineBadge): Line => ({ ...l, night: false })
const dans = (at: number, now: number) => Math.max(0, Math.floor((at - now) / 60_000))
/** Minutes en gros, l'heure au-delà d'une heure. */
const Big = ({ at, now }: { at: number; now: number }) =>
  dans(at, now) > 59 ? <b className="big">{hour(at)}</b> : (
    <b className="big">
      {dans(at, now)} <small>min</small>
    </b>
  )

/** Le prochain transport à prendre, comme sur un écran de quai. */
function Prochain({ p, vue, now, ensuite }: { p: NonNullable<Vue['prochain']>; vue: Vue; now: number; ensuite?: boolean }) {
  const apres = vue.suite.filter((t) => t > p.at).slice(0, 3)
  // Des minutes, sauf si tout est à plus d'une heure : on ne mélange pas minutes et heures.
  const proches = apres.filter((t) => dans(t, now) <= 59)
  const puis = proches.length ? `puis ${proches.map((t) => dans(t, now)).join(', ')} min` : apres.length ? `puis ${apres.map(hour).join(', ')}` : ''
  return (
    <div className="now-next">
      <p className="now-line">
        {vue.phase !== 'attente' && <Bullet line={asLine(p.line)} />}
        <span>
          {ensuite && 'Ensuite '}vers <strong>{shortDest(p.dest)}</strong>
          {p.mission && ` (${p.mission})`}
        </span>
      </p>
      <p className="now-count">
        {p.at < now - 60_000 ? <b className="big word">manqué</b> : p.quai && !ensuite ? <b className="big word">à quai</b> : <Big at={p.at} now={now} />}
        <span>
          {hour(p.at)}
          {p.voie && `, voie ${p.voie}`}
          {p.retard > 0 && <em> +{p.retard} min</em>}
          <br />
          {puis || (p.direct ? '' : 'horaire prévu')}
        </span>
      </p>
      <p className="now-where">
        {ensuite ? `à prendre à ${p.arret}` : p.board ? `Montez ${boarding(p.board)}` : ''}
      </p>
    </div>
  )
}

function consigne(f: Suivi, vue: Vue, now: number) {
  const p = vue.prochain
  if (vue.phase === 'bord') {
    const b = vue.bord!
    return { titre: b.reste <= 1 ? `Descendez au prochain arrêt : ${b.descendre}` : `Descendez à ${b.descendre}`, detail: b.reste <= 1 ? '' : `Dans ${b.reste} arrêts. Prochain : ${b.suivant}` }
  }
  const pied = `${Math.max(1, Math.round((vue.marche ?? 0) / 60_000))} min à pied`
  if (vue.phase === 'marche') {
    if (!p) return { titre: `Marchez jusqu'à ${f.to.name}`, detail: pied }
    if (!vue.parti && (vue.avance ?? 0) > 60_000) return { titre: dans(now + vue.avance!, now) > 59 ? `Partez à ${hour(now + vue.avance!)}` : `Partez dans ${dans(now + vue.avance!, now)} min`, detail: `${p.arret} est à ${pied}` }
    const avance = Math.floor((vue.avance ?? 0) / 60_000)
    return { titre: `Rejoignez ${p.arret}`, detail: `${pied}${avance >= 1 ? `, ${avance} min d'avance` : ''}` }
  }
  return { titre: p ? `Attendez à ${p.arret}` : '', detail: '' }
}

function Etapes({ f, vue }: { f: Suivi; vue: Vue }) {
  return (
    <ol className="course">
      {vue.etapes.map((l, i) => (
        <li key={i} className={i < f.step ? 'past' : i === f.step ? 'current' : ''} aria-current={i === f.step ? 'step' : undefined}>
          <time>{hour(l.start)}</time>
          {l.ride ? <Bullet line={asLine(l.ride.line)} /> : <Footprints aria-label="À pied" />}
          <span>
            {l.ride ? (
              <>
                {l.from} <span aria-label="jusqu'à">→</span> {l.to}
              </>
            ) : i === vue.etapes.length - 1 ? (
              f.to.name
            ) : (
              `Jusqu'à ${vue.etapes[i + 1].from}`
            )}
          </span>
        </li>
      ))}
      <li className="end">
        <time>{hour(vue.arrivee)}</time>
        <i aria-hidden />
        <strong>{f.to.name}</strong>
      </li>
    </ol>
  )
}

export function Follow() {
  const { f, vue, now, refus, precis, calcul } = useSuivi()
  if (!f || !vue)
    return (
      <main className="page message">
        <p>Aucun trajet en cours.</p>
        <button className="button" onClick={() => go({}, true)}>
          Choisir une destination
        </button>
      </main>
    )
  const fin = () => {
    arreter()
    go({}, true)
  }
  const { titre, detail } = consigne(f, vue, now)
  return (
    <main className="page">
      <header className="band">
        <div className="bar">
          <button className="icon-button" onClick={() => back({})} aria-label="Retour">
            <ArrowLeft />
          </button>
          <button className="save" onClick={fin}>
            Arrêter le suivi
          </button>
        </div>
        <h1 className="stop-title">{f.to.name}</h1>
        <p className="arrive">
          {vue.phase === 'arrive' ? 'Vous êtes arrivé' : (
            <>
              Arrivée à <strong>{hour(vue.arrivee)}</strong>, dans {dans(vue.arrivee, now)} min
            </>
          )}
        </p>
      </header>

      {vue.phase === 'arrive' ? (
        <button className="button wide" onClick={fin}>
          Terminer
        </button>
      ) : (
        <>
          <section className="now" aria-live="polite" aria-atomic="true">
            <div className="now-top">
              {vue.bord ? <Bullet line={asLine(vue.bord.ligne)} big /> : vue.phase === 'marche' ? <Footprints /> : vue.prochain && <Bullet line={asLine(vue.prochain.line)} big />}
              <div>
                <h2>{titre}</h2>
                {detail && <p>{detail}</p>}
              </div>
            </div>
            {vue.bord && (
              <p className="now-count">
                <Big at={vue.bord.at} now={now} />
                <span>
                  arrivée à {vue.bord.descendre}
                  <br />à {hour(vue.bord.at)}
                </span>
              </p>
            )}
            {vue.prochain && <Prochain p={vue.prochain} vue={vue} now={now} ensuite={vue.phase === 'bord'} />}
          </section>

          <div className="actions fix">
            {vue.phase === 'bord' ? (
              <button className="button light-blue" onClick={() => corrige('suite')}>
                Je suis descendu
              </button>
            ) : vue.phase === 'attente' ? (
              <>
                <button className="button light-blue" onClick={() => corrige('monte')}>
                  Je suis dedans
                </button>
                <button className="button light-blue" onClick={() => corrige('rate')}>
                  Je l'ai raté
                </button>
              </>
            ) : (
              <button className="button light-blue" onClick={() => corrige('suite')}>
                J'y suis
              </button>
            )}
          </div>
          <p className="soft state" role="status">
            {calcul
              ? 'Correspondance perdue : recherche du meilleur trajet…'
              : refus
                ? "Position refusée : le suivi avance selon l'heure prévue. Utilisez les boutons si besoin."
                : precis
                  ? 'Suivi avec votre position.'
                  : "Position imprécise ici : le suivi avance selon l'heure prévue."}
          </p>
        </>
      )}

      {dansApp && vue.phase !== 'arrive' && <p className="soft">Vous pouvez verrouiller le téléphone : le trajet continue sur l'écran verrouillé et dans le widget.</p>}
      {!dansApp && !surAndroid && vue.phase !== 'arrive' && (
        <section className="to-widget">
          <a className="button" href={lienWidget(f)}>
            <Smartphone /> Envoyer au widget
          </a>
          <button className="link" onClick={() => go({ widget: true })}>
            Installer le widget
          </button>
        </section>
      )}
      <Etapes f={f} vue={vue} />
    </main>
  )
}

/** Rappel du trajet suivi, sur l'accueil. */
export function EnCours() {
  const a = useApercu()
  if (!a || a.vue.phase === 'arrive') return null
  const { f, vue, now } = a
  const p = vue.prochain
  return (
    <button className="promo ongoing" onClick={() => go({ follow: true })}>
      {p ? <Bullet line={asLine(p.line)} big /> : <Footprints />}
      <span>
        <strong>Trajet vers {f.to.name}</strong>
        <span className="soft">{p ? `${lineName(asLine(p.line))} à ${p.arret} ${dans(p.at, now) > 59 ? `à ${hour(p.at)}` : `dans ${dans(p.at, now)} min`}` : `Arrivée à ${hour(vue.arrivee)}`}</span>
      </span>
    </button>
  )
}
