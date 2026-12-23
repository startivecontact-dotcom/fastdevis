import { lineName, type Line, type Stop } from '../lib/network.ts'

export function Bullet({ line, big }: { line: Line; big?: boolean }) {
  const round = line.mode === 'metro'
  return (
    <span className={`bullet ${round ? 'round' : ''} ${big ? 'big' : ''}`} style={{ background: line.color, color: line.text }} aria-label={lineName(line)} role="img">
      {line.label}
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

/** Couleurs officielles de la ligne ; sous un texte blanc, le fond est assombri juste assez pour rester lisible. */
export function lineColors(line: Line) {
  if (line.text !== '#ffffff') return { background: line.color, color: '#0b0f1c' }
  let rgb = [1, 3, 5].map((i) => parseInt(line.color.slice(i, i + 2), 16))
  const luminance = () => {
    const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  while (1.05 / (luminance() + 0.05) < 4.6) rgb = rgb.map((v) => Math.floor(v * 0.96))
  return { background: `rgb(${rgb.join(' ')})`, color: '#ffffff' }
}
