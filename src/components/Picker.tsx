import { ArrowLeft, Clock3, LocateFixed, MapPin, X } from 'lucide-react'
import { useDeferredValue, useEffect, useRef, useState } from 'react'
import type { Network, Stop } from '../lib/network.ts'
import { back, go, HERE, type Place, type Route } from '../lib/route.ts'
import { GEO_ERRORS, locate, usePlaces, useRecents } from '../lib/trips.ts'
import { Bullets } from './Bullet.tsx'

const TITLES = { de: "D'où partez-vous ?", vers: 'Où allez-vous ?', arret: 'Quel arrêt ?' }

/** Recherche plein écran : arrêts tout de suite, puis adresses et lieux. */
export function Picker({ route, network }: { route: Route; network?: Network }) {
  const pick = route.pick!
  const [query, setQuery] = useState('')
  const [near, setNear] = useState<{ stop: Stop; meters: number }[]>()
  const [geoError, setGeoError] = useState('')
  const [locating, setLocating] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const recents = useRecents()
  const q = useDeferredValue(query)
  const typed = q.trim().length >= 2
  const stops = typed ? (network?.search(q) ?? []).slice(0, pick === 'arret' ? 25 : 8) : []
  const places = usePlaces(pick === 'arret' ? '' : q)

  useEffect(() => input.current?.focus(), [])

  const choose = (p: Place) => {
    const next = { ...route, pick: undefined }
    go(pick === 'de' ? { ...next, from: p } : { ...next, to: p }, true)
  }
  const chooseStop = (s: Stop) => (pick === 'arret' ? go({ stop: s.id }, true) : choose({ id: s.id, name: s.name }))
  const around = () => {
    setGeoError('')
    setLocating(true)
    locate()
      .then(({ lat, lon }) => {
        const found = network?.near(lat, lon) ?? []
        setNear(found)
        if (!found.length) setGeoError("Aucun arrêt d'Île-de-France à moins de 1,5 km de vous.")
      })
      .catch((e: Error) => setGeoError(GEO_ERRORS[e.message]))
      .finally(() => setLocating(false))
  }

  const stopRow = (s: Stop, meters?: number) => (
    <li key={s.id}>
      <button onClick={() => chooseStop(s)}>
        <span className="row-text">
          <strong>{s.name}</strong>
          <span className="soft">{meters === undefined ? s.town : `à ${Math.max(10, Math.round(meters / 10) * 10)} m`}</span>
          <Bullets stop={s} max={8} />
        </span>
      </button>
    </li>
  )

  return (
    <main className="page picker">
      <div className="picker-top">
        <button className="icon-button" onClick={() => back({ ...route, pick: undefined })} aria-label="Retour">
          <ArrowLeft />
        </button>
        <input
          ref={input}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={TITLES[pick]}
          aria-label={TITLES[pick]}
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="search"
        />
        {query && (
          <button className="icon-button" onClick={() => (setQuery(''), input.current?.focus())} aria-label="Effacer">
            <X />
          </button>
        )}
      </div>

      {!typed && (
        <ul className="rows">
          <li>
            {pick === 'arret' ? (
              <button onClick={around} disabled={!network || locating}>
                <LocateFixed className="lead-icon" />
                <strong>{locating ? 'Recherche de votre position…' : 'Arrêts autour de moi'}</strong>
              </button>
            ) : (
              <button onClick={() => choose(HERE)}>
                <LocateFixed className="lead-icon" />
                <strong>Ma position</strong>
              </button>
            )}
          </li>
          {pick !== 'arret' &&
            recents.map((p) => (
              <li key={p.id}>
                <button onClick={() => choose(p)}>
                  <Clock3 className="lead-icon quiet" />
                  <strong>{p.name}</strong>
                </button>
              </li>
            ))}
        </ul>
      )}
      {geoError && (
        <p className="notice" role="status">
          {geoError}
        </p>
      )}
      {!typed && !!near?.length && <ul className="rows">{near.map((n) => stopRow(n.stop, n.meters))}</ul>}

      {typed && (
        <>
          <ul className="rows">{stops.map((s) => stopRow(s))}</ul>
          {!!places.length && (
            <>
              <h2 className="rows-title">Adresses et lieux</h2>
              <ul className="rows">
                {places.map((p) => (
                  <li key={p.id + p.name}>
                    <button onClick={() => choose({ id: p.id, name: p.name })}>
                      <MapPin className="lead-icon quiet" />
                      <span className="row-text">
                        <strong>{p.name}</strong>
                        <span className="soft">{p.town}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {network && !stops.length && !places.length && (
            <p className="empty">{pick === 'arret' || q.trim().length > 3 ? `Rien trouvé pour « ${q.trim()} » pour le moment.` : 'Continuez à taper pour chercher une adresse.'}</p>
          )}
        </>
      )}
    </main>
  )
}
