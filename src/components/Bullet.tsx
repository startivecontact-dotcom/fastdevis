import { lineName, type Line, type Mode, type Stop } from '../lib/network.ts'

export function Bullet({ line, big }: { line: Line; big?: boolean }) {
  const round = line.mode === 'metro' || line.mode === 'rer'
  return (
    <span className={`bullet ${round ? 'round' : ''} ${big ? 'big' : ''}`} style={{ background: line.color, color: line.text }} aria-label={lineName(line)} role="img">
      {line.label}
    </span>
  )
}

const MARKS: Record<Mode, string> = { metro: 'M', tram: 'T', rer: 'RER', train: 'Train', ter: 'Train', bus: 'Bus', navette: 'Navette', cable: 'Câble' }
/** Repère du mode de transport, devant la pastille de ligne. */
export function ModeMark({ mode }: { mode: Mode }) {
  const label = MARKS[mode]
  return (
    <span className={`mark ${label.length === 1 ? 'letter' : label === 'RER' ? 'rer' : ''}`} aria-hidden>
      {label}
    </span>
  )
}

/** Une seule pastille TER, et les bus au-delà du nombre voulu résumés en « +12 ». */
export const distinct = (lines: Line[]) => lines.filter((l, i) => l.mode !== 'ter' || lines.findIndex((o) => o.mode === 'ter') === i)

export function Bullets({ stop, max }: { stop: Stop; max: number }) {
  const all = distinct(stop.lines)
  return (
    <span className="bullets">
      {all.slice(0, max).map((l) => (
        <Bullet key={l.id} line={l} />
      ))}
      {all.length > max && <span className="more">+{all.length - max}</span>}
    </span>
  )
}
