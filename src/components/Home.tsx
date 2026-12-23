import { Clock3, Search, Smartphone, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ERRORS, sameBoard, setSaved, upcoming, useBoard, useInfos, useNow, useSaved, type Saved } from '../lib/live.ts'
import { isRail, lineName, type Line, type Network, type Stop } from '../lib/network.ts'
import { dansApp } from '../lib/natif.ts'
import { go, type Route } from '../lib/route.ts'
import { useRecents } from '../lib/trips.ts'
import { Bullet } from './Bullet.tsx'
import { Display } from './Display.tsx'
import { EnCours } from './Follow.tsx'
import { Planner } from './Planner.tsx'
import { Scene } from './Scene.tsx'

function Panel({ stop, line, saved, now, onRemove }: { stop: Stop; line: Line; saved: Saved; now: number; onRemove?: () => void }) {
  const { board, error } = useBoard(stop.id)
  const infos = useInfos(stop, line)
  const list = board ? upcoming(board, stop, line, saved.towards, now) : []
  return (
    <li className="panel">
      <button className="panel-main" onClick={() => go({ stop: stop.id, line: line.id })}>
        <span className="panel-stop">{stop.name}</span>
        {list.length ? (
          <span className="displays">
            <Display line={line} list={list} now={now} infos={infos} max={isRail(line.mode) ? 4 : 2} />
          </span>
        ) : (
          <span className="empty">
            <Bullet line={line} />{' '}
            {board ? 'Aucun passage annoncé pour le moment.' : error ? (ERRORS[error] ?? ERRORS.prim_indisponible) : 'Chargement des horaires…'}
          </span>
        )}
      </button>
      {onRemove && (
        <button className="remove" onClick={onRemove} aria-label={`Retirer ${lineName(line)}, ${stop.name}`}>
          <X />
        </button>
      )}
    </li>
  )
}

interface InstallEvent extends Event {
  prompt(): Promise<void>
}

function Install() {
  const [event, setEvent] = useState<InstallEvent>()
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault()
      setEvent(e as InstallEvent)
    }
    addEventListener('beforeinstallprompt', on)
    return () => removeEventListener('beforeinstallprompt', on)
  }, [])
  if (dansApp || matchMedia('(display-mode: standalone)').matches) return null
  const ios = /iPhone|iPad/.test(navigator.userAgent)
  if (!event && !ios) return null
  return (
    <aside className="install">
      <p>
        <strong>Gardez Quai sur votre écran d'accueil.</strong>{' '}
        {event ? "Vos arrêts s'ouvrent d'un geste." : 'Dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».'}
      </p>
      {event && (
        <button className="button" onClick={() => event.prompt().then(() => setEvent(undefined))}>
          Installer
        </button>
      )}
    </aside>
  )
}

export function Home({ network, route }: { network?: Network; route: Route }) {
  const saved = useSaved()
  const recents = useRecents()
  const now = useNow()
  const [editing, setEditing] = useState(false)

  const panels = saved.flatMap((s) => {
    const stop = network?.stop(s.stop)
    const line = stop?.lines.find((l) => l.id === s.line)
    return stop && line ? [{ s, stop, line }] : []
  })

  return (
    <main className="home">
      <header className="hero">
        <Scene />
        <div className="hero-text">
          <p className="brand">Quai</p>
          <h1>Où allez-vous ?</h1>
        </div>
      </header>
      <div className="page">
        <Planner route={route} />
        <EnCours />
        {!!recents.length && (
          <div className="chips recents" role="group" aria-label="Destinations récentes">
            {recents.map((r) => (
              <button key={r.id} onClick={() => go({ from: route.from, to: r })}>
                <Clock3 aria-hidden /> {r.name}
              </button>
            ))}
          </div>
        )}

        <div className="heading">
          <h2>Prochains passages</h2>
          {!!panels.length && <button onClick={() => setEditing(!editing)}>{editing ? 'Terminé' : 'Modifier'}</button>}
        </div>
        {panels.length ? (
          <ul className="panels">
            {panels.map(({ s, stop, line }) => (
              <Panel
                key={s.stop + s.line}
                stop={stop}
                line={line}
                saved={s}
                now={now}
                onRemove={editing ? () => setSaved(saved.filter((o) => !sameBoard(s)(o))) : undefined}
              />
            ))}
          </ul>
        ) : (
          <p className="soft">Ouvrez un arrêt, choisissez votre ligne et touchez Garder : son écran s'affichera ici, en direct.</p>
        )}
        <button className="button wide" onClick={() => go({ pick: 'arret' })}>
          <Search /> {panels.length ? 'Voir un autre arrêt' : 'Chercher un arrêt'}
        </button>

        <button className="promo" onClick={() => go({ widget: true })}>
          <Smartphone />
          <span>
            <strong>{dansApp ? 'Ajouter le widget' : 'Mettre le widget sur mon iPhone'}</strong>
            <span className="soft">Votre trajet et le prochain passage sur l'écran d'accueil.</span>
          </span>
        </button>
        <Install />
        <p className="foot">
          Quai est une application indépendante, sans lien avec Île-de-France Mobilités, la RATP ou la SNCF. Horaires, trajets et infos trafic : données
          d’Île-de-France Mobilités. <a href="/confidentialite.html">Confidentialité</a>
        </p>
      </div>
    </main>
  )
}
