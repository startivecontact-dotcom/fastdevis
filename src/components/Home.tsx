import { LocateFixed, Search, X } from 'lucide-react'
import { useDeferredValue, useEffect, useState } from 'react'
import { ERRORS, sameBoard, setSaved, upcoming, useBoard, useNow, useSaved, type Saved } from '../lib/live.ts'
import { lineName, type Line, type Network, type Stop } from '../lib/network.ts'
import { go } from '../lib/route.ts'
import { Next, WaitText } from './BoardScreen.tsx'
import { Bullet, Bullets, lineColors } from './Bullet.tsx'

function Panel({ stop, line, saved, now, onRemove }: { stop: Stop; line: Line; saved: Saved; now: number; onRemove?: () => void }) {
  const { board, error } = useBoard(stop.id)
  const list = board ? upcoming(board, stop, line, saved.towards, now) : []
  // Un seul panneau, plusieurs sens : on montre le prochain passage de chacune des deux premières destinations.
  const dests = [...new Set(list.map((d) => d.dest))].slice(0, 2)
  return (
    <li className="panel" style={lineColors(line)}>
      <button className="panel-main" onClick={() => go({ stop: stop.id, line: line.id })}>
        <span className="panel-head">
          <Bullet line={line} />
          <span>{stop.name}</span>
        </span>
        {dests.map((dest) => {
          const items = list.filter((d) => d.dest === dest)
          return (
            <span className="panel-row" key={dest}>
              <span className="to">
                <strong>{dest}</strong>
                <Next items={items.slice(1, 3)} now={now} />
              </span>
              <WaitText d={items[0]} now={now} />
            </span>
          )
        })}
        {!dests.length && (
          <span className="panel-row">
            <span>{board ? 'Aucun passage annoncé pour le moment.' : error ? (ERRORS[error] ?? ERRORS.prim_indisponible) : 'Chargement…'}</span>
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
  if (matchMedia('(display-mode: standalone)').matches) return null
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

export function Home({ network }: { network?: Network }) {
  const saved = useSaved()
  const now = useNow()
  const [query, setQuery] = useState('')
  const [near, setNear] = useState<{ stop: Stop; meters: number }[]>()
  const [locating, setLocating] = useState(false)
  const [geoError, setGeoError] = useState('')
  const [editing, setEditing] = useState(false)
  const q = useDeferredValue(query)
  const typed = q.trim().length >= 2
  const results = typed ? (network?.search(q) ?? []) : []

  const locate = () => {
    if (!network) return
    setGeoError('')
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const found = network.near(coords.latitude, coords.longitude)
        setLocating(false)
        setQuery('')
        setNear(found)
        if (!found.length) setGeoError("Aucun arrêt d'Île-de-France à moins de 1,5 km de vous.")
      },
      (e) => {
        setLocating(false)
        setGeoError(e.code === 1 ? "La position est refusée pour ce site. Autorisez-la dans le navigateur, ou tapez le nom de l'arrêt." : 'Position introuvable. Tapez le nom de l’arrêt.')
      },
      { timeout: 10_000, maximumAge: 60_000 },
    )
  }

  const panels = saved.flatMap((s) => {
    const stop = network?.stop(s.stop)
    const line = stop?.lines.find((l) => l.id === s.line)
    return stop && line ? [{ s, stop, line }] : []
  })
  const browsing = typed || !!near?.length

  return (
    <main className="page home">
      {!saved.length && !browsing && <h1 className="lead">Combien de temps avant le prochain ?</h1>}

      <div className="search">
        <Search aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Gare, station ou arrêt"
          aria-label="Chercher une gare, une station ou un arrêt"
          autoComplete="off"
          enterKeyHint="search"
        />
        <button onClick={locate} disabled={!network || locating} aria-label="Arrêts autour de moi">
          <LocateFixed className={locating ? 'spin' : ''} />
        </button>
      </div>
      {geoError && (
        <p className="notice" role="status">
          {geoError}
        </p>
      )}

      {typed && network && !results.length && <p className="empty">Aucun arrêt ne correspond à « {q.trim()} ».</p>}
      {browsing && (
        <>
          {!typed && (
            <div className="heading">
              <h2>Autour de vous</h2>
              <button onClick={() => setNear(undefined)}>Fermer</button>
            </div>
          )}
          <ul className="stops">
            {(typed ? results.map((stop) => ({ stop, meters: undefined })) : near!).map(({ stop, meters }) => (
              <li key={stop.id}>
                <button onClick={() => go(stop.lines.length === 1 ? { stop: stop.id, line: stop.lines[0].id } : { stop: stop.id })}>
                  <span className="stop-name">
                    <strong>{stop.name}</strong>
                    <span className="soft">{meters === undefined ? stop.town : `${Math.max(10, Math.round(meters / 10) * 10)} m`}</span>
                  </span>
                  <Bullets stop={stop} max={7} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {!browsing && !!panels.length && (
        <>
          <div className="heading">
            <h1>Mes arrêts</h1>
            <button onClick={() => setEditing(!editing)}>{editing ? 'Terminé' : 'Modifier'}</button>
          </div>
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
        </>
      )}
      {!saved.length && !browsing && (
        <p className="soft intro">Cherchez votre arrêt, choisissez la ligne, puis touchez Garder : le temps d'attente s'affichera ici dès l'ouverture.</p>
      )}

      {!browsing && <Install />}
      <p className="foot">Quai est une application indépendante, sans lien avec la RATP ni la SNCF. Données : Île-de-France Mobilités.</p>
    </main>
  )
}
