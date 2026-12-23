import { useEffect, useState } from 'react'
import { hour, isRail, wait, type Departure } from '../lib/live.ts'
import type { Line, Mode } from '../lib/network.ts'

const NOUN: Record<Mode, string> = { metro: 'métro', tram: 'tram', bus: 'bus', navette: 'navette', cable: 'cabine', rer: 'train', train: 'train', ter: 'train' }

const clock = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Paris' })
export function Clock() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const [h, m, s] = clock.format(now).split(':')
  return (
    <span className="clock" aria-hidden>
      {h}:{m}
      <small>{s}</small>
    </span>
  )
}

function WaitText({ d, now }: { d: Departure; now: number }) {
  const w = wait(d, now)
  return (
    <span className={`wait ${w.unit ? '' : 'word'} ${d.cancelled ? 'cancelled' : ''}`}>
      {w.big}
      {w.unit && <small> {w.unit}</small>}
    </span>
  )
}

/** Panneau de quai : une direction, le premier et le deuxième passage côte à côte. */
export function Direction({ line, dest, items, now }: { line: Line; dest: string; items: Departure[]; now: number }) {
  const feminine = line.mode === 'navette' || line.mode === 'cable'
  return (
    <span className="direction">
      <strong className="dest">{dest}</strong>
      <span className="cells">
        {[0, 1].map((i) => (
          <span className="cell" key={i}>
            <span className="rank">
              {i ? '2' : '1'}
              <sup>{i ? 'e' : feminine ? 're' : 'er'}</sup> {NOUN[line.mode]}
            </span>
            {items[i] ? <WaitText d={items[i]} now={now} /> : <span className="wait none" aria-label="non annoncé">--</span>}
          </span>
        ))}
      </span>
    </span>
  )
}

/** Tableau de gare : une ligne par train, avec l'heure, la mission et la voie. */
export function Train({ d, now }: { d: Departure; now: number }) {
  return (
    <span className={`train ${d.cancelled ? 'off' : ''}`}>
      <WaitText d={d} now={now} />
      <span className="to">
        <strong className="dest">{d.dest}</strong>
        <span className="detail">
          {hour(d.at)}
          {d.mission && ` · ${d.mission}`}
          {d.late && !d.cancelled && <em> retard {d.late} min</em>}
        </span>
      </span>
      {d.platform && (
        <span className="track">
          <small>Voie</small>
          {d.platform}
        </span>
      )}
    </span>
  )
}

/** Affichage complet d'une ligne à un arrêt, au format qui convient à son mode. */
export function Display({ line, list, now, max }: { line: Line; list: Departure[]; now: number; max: number }) {
  if (isRail(line.mode)) return list.slice(0, max).map((d, i) => <Train key={`${d.at}${d.dest}${i}`} d={d} now={now} />)
  const dests = [...new Set(list.map((d) => d.dest))].slice(0, max)
  return dests.map((dest) => <Direction key={dest} line={line} dest={dest} items={list.filter((d) => d.dest === dest)} now={now} />)
}
