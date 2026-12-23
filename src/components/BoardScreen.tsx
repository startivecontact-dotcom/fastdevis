import { ArrowLeft, Star } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ERRORS, groupByDest, hour, isRail, sameBoard, setSaved, upcoming, useBoard, useNow, useSaved, wait, type Departure } from '../lib/live.ts'
import { lineName, type Line, type Stop } from '../lib/network.ts'
import { back } from '../lib/route.ts'
import { Bullet, lineColors } from './Bullet.tsx'

export function WaitText({ d, now }: { d: Departure; now: number }) {
  const w = wait(d, now)
  return (
    <span className={`wait ${w.unit ? '' : 'word'} ${d.cancelled ? 'cancelled' : ''}`}>
      {w.big}
      {w.unit && <small> {w.unit}</small>}
    </span>
  )
}

function Extras({ d }: { d: Departure }) {
  const parts = [d.platform && `Voie ${d.platform}`, d.mission, d.late && !d.cancelled && `retard ${d.late} min`].filter(Boolean)
  return parts.length ? <span className="extras">{parts.join(' · ')}</span> : null
}

export function BoardScreen({ stop, line }: { stop: Stop; line: Line }) {
  const { board, error } = useBoard(stop.id)
  const now = useNow()
  const saved = useSaved()
  const mine = saved.find(sameBoard({ stop: stop.id, line: line.id }))
  const [towards, setTowards] = useState<string[]>(mine?.towards ?? [])

  useEffect(() => {
    const before = document.title
    document.title = `${lineName(line)}, ${stop.name}`
    return () => {
      document.title = before
    }
  }, [stop, line])

  const all = board ? upcoming(board, stop, line, [], now) : []
  const dests = [...new Set([...towards, ...all.map((d) => d.dest)])].sort((a, b) => a.localeCompare(b, 'fr'))
  const list = towards.length ? all.filter((d) => towards.includes(d.dest)) : all
  const minutesOld = board ? Math.floor((now - board.updatedAt) / 60_000) : 0

  const choose = (next: string[]) => {
    setTowards(next)
    if (mine) setSaved(saved.map((s) => (s === mine ? { ...s, towards: next } : s)))
  }
  const toggleSave = () => setSaved(mine ? saved.filter((s) => s !== mine) : [...saved, { stop: stop.id, line: line.id, towards }])

  return (
    <main className="board">
      <header style={lineColors(line)}>
        <div className="bar">
          <button className="icon-button" onClick={() => back({ stop: stop.id })} aria-label="Retour">
            <ArrowLeft />
          </button>
          <button className="save" onClick={toggleSave} aria-pressed={!!mine}>
            <Star fill={mine ? 'currentColor' : 'none'} />
            {mine ? 'Gardé' : 'Garder'}
          </button>
        </div>
        <div className="plate">
          <Bullet line={line} big />
          <h1>{stop.name}</h1>
        </div>
      </header>

      {dests.length > 1 && (
        <div className="chips" role="group" aria-label="Destinations">
          <button aria-pressed={!towards.length} onClick={() => choose([])}>
            Toutes
          </button>
          {dests.map((d) => (
            <button key={d} aria-pressed={towards.includes(d)} onClick={() => choose(towards.includes(d) ? towards.filter((t) => t !== d) : [...towards, d])}>
              {d}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="notice" role="status">
          {ERRORS[error] ?? ERRORS.prim_indisponible}
          {board && minutesOld > 0 && ` Derniers horaires reçus il y a ${minutesOld} min.`}
        </p>
      )}

      <div className={minutesOld >= 4 ? 'stale' : ''}>
        {!board && !error && (
          <ul className="rows" aria-busy="true" aria-label="Chargement des horaires">
            {[0, 1, 2].map((i) => (
              <li key={i} className="skeleton" />
            ))}
          </ul>
        )}
        {board && !list.length && (
          <p className="empty">{all.length ? 'Aucun passage annoncé vers cette destination.' : 'Aucun passage annoncé pour le moment.'}</p>
        )}
        {isRail(line.mode) ? (
          <ul className="rows">
            {list.slice(0, 12).map((d, i) => (
              <li key={`${d.at}${d.dest}${i}`}>
                <time>{hour(d.at)}</time>
                <span className="to">
                  <strong>{d.dest}</strong>
                  <Extras d={d} />
                </span>
                <WaitText d={d} now={now} />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="rows">
            {groupByDest(list).map(({ dest, items }) => (
              <li key={dest}>
                <span className="to">
                  <strong>{dest}</strong>
                  <Next items={items.slice(1, 4)} now={now} />
                </span>
                <WaitText d={items[0]} now={now} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {board && !error && <p className="foot">Actualisé à {hour(board.updatedAt)}, données Île-de-France Mobilités</p>}
    </main>
  )
}

export function Next({ items, now }: { items: Departure[]; now: number }) {
  if (!items.length) return null
  return (
    <span className="extras">
      puis{' '}
      {items
        .map((d) => {
          const w = wait(d, now)
          return w.unit ? `${w.big} min` : w.big.toLowerCase()
        })
        .join(', ')}
    </span>
  )
}
