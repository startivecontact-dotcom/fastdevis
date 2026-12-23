import { hour, isRail, shortDest, wait, type Departure, type Info } from '../lib/live.ts'
import type { Line, Mode } from '../lib/network.ts'
import { Bullet, ModeMark } from './Bullet.tsx'

const NOUN: Record<Mode, string> = { metro: 'métro', tram: 'tram', bus: 'bus', navette: 'navette', cable: 'cabine', rer: 'train', train: 'train', ter: 'train' }

interface Common {
  line: Line
  now: number
  infos: Info[] | null
}

/** L'encart blanc des écrans : une info trafic à la fois, en alternance. */
function InfoText({ infos, now }: { infos: Info[] | null; now: number }) {
  if (!infos) return null
  if (!infos.length) return <span>Aucune perturbation signalée sur la ligne.</span>
  const i = Math.floor(now / 10_000) % infos.length
  return <span className={infos[i].level ? 'strong' : ''}>{infos[i].title}</span>
}

function Digits({ d, now }: { d: Departure; now: number }) {
  const w = wait(d, now)
  return (
    <span className={`digits ${w.digits ? '' : 'word'} ${w.text === '0' ? 'due' : ''}`} role="img" aria-label={w.spoken}>
      {w.text}
    </span>
  )
}

/** Écran de quai (métro, tram, bus) : une direction, les deux prochains passages. */
function Platform({ line, dest, items, now, infos }: Common & { dest: string; items: Departure[] }) {
  const feminine = line.mode === 'navette' || line.mode === 'cable'
  const name = shortDest(dest)
  return (
    <span className="siel">
      <span className="siel-top">
        <ModeMark mode={line.mode} />
        <Bullet line={line} />
        <strong className={name.length > 26 ? 'tiny' : name.length > 17 ? 'small' : ''}>{name}</strong>
        <span className="clock">{hour(now)}</span>
      </span>
      <span className="siel-main">
        {[0, 1].map((i) => (
          <span className="cell" key={i}>
            <span className="rank">
              {i + 1}
              <sup>{i ? 'e' : feminine ? 're' : 'er'}</sup> {NOUN[line.mode]}
            </span>
            {items[i] ? <Digits d={items[i]} now={now} /> : <span className="digits" />}
          </span>
        ))}
        <span className="info">
          <i aria-hidden>i</i>
          <InfoText infos={infos} now={now} />
        </span>
      </span>
      <span className="siel-strip" style={{ background: line.color }} />
    </span>
  )
}

/** Écran de gare (RER, train) : la liste des prochains trains, avec mission et voie. */
function Station({ line, list, now, infos }: Common & { list: Departure[] }) {
  const dests = [...new Set(list.map((d) => shortDest(d.dest)))]
  return (
    <span className="gare">
      <span className="gare-top" style={{ borderColor: line.color }}>
        <ModeMark mode={line.mode} />
        <Bullet line={line} />
        <strong>{dests.slice(0, 3).join(' • ')}</strong>
        <span className="clock">{hour(now)}</span>
      </span>
      {list.map((d, i) => {
        const w = wait(d, now)
        const soon = w.text === '0'
        return (
          <span className={`train ${d.cancelled ? 'off' : ''}`} key={`${d.at}${d.dest}${i}`}>
            <span className="mission">{d.mission ?? hour(d.at)}</span>
            <strong>{shortDest(d.dest)}</strong>
            <span className="due-box">
              <span className={`mins ${w.digits && !soon ? '' : 'word'}`} role="img" aria-label={w.spoken}>
                {soon ? w.spoken : w.text}
              </span>
              <span className="side">
                {d.platform && !d.cancelled && <span>voie {d.platform}</span>}
                {d.late && !d.cancelled && <em>+{d.late} min</em>}
              </span>
            </span>
          </span>
        )
      })}
      <span className="gare-info">
        <i aria-hidden>i</i>
        <InfoText infos={infos} now={now} />
      </span>
    </span>
  )
}

export function Display({ list, max, ...common }: Common & { list: Departure[]; max: number }) {
  if (isRail(common.line.mode)) return <Station {...common} list={list.slice(0, max)} />
  const dests = [...new Set(list.map((d) => d.dest))].slice(0, max)
  return dests.map((dest) => <Platform key={dest} {...common} dest={dest} items={list.filter((d) => d.dest === dest)} />)
}
