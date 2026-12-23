import source from '../widget/quai.js?raw'
import type { Line, Stop } from './network.ts'

/** Script Scriptable prêt à coller, réglé sur un arrêt, une ligne et des directions. */
export function widgetScript(stop: Stop, line: Line, towards: string[], site = location.origin) {
  const ids = line.mode === 'ter' ? stop.lines.filter((l) => l.mode === 'ter').map((l) => l.id) : [line.id]
  const reglage = {
    site,
    arret: stop.id,
    nom: stop.name,
    ligne: { id: line.id, ids, label: line.label, mode: line.mode, color: line.color, text: line.text },
    vers: towards,
  }
  return source.replace('const REGLAGE = {}', () => `const REGLAGE = ${JSON.stringify(reglage, null, 2)}`)
}
