import source from '../widget/quai.js?raw'
import moteur from '../widget/suivi.js?raw'
import type { Line, Stop } from './network.ts'

/** Script Scriptable prêt à coller. L'arrêt est facultatif : sans lui, le widget ne montre que les trajets suivis. */
export function widgetScript(stop: Stop | undefined, line: Line | undefined, towards: string[], site = location.origin) {
  const reglage = {
    site,
    ...(stop &&
      line && {
        arret: stop.id,
        nom: stop.name,
        ligne: {
          id: line.id,
          ids: line.mode === 'ter' ? stop.lines.filter((l) => l.mode === 'ter').map((l) => l.id) : [line.id],
          label: line.label,
          mode: line.mode,
          color: line.color,
          text: line.text,
        },
        vers: towards,
      }),
  }
  return source
    .replace('const REGLAGE = {}', () => `const REGLAGE = ${JSON.stringify(reglage, null, 2)}`)
    .replace('// [suivi.js]', () => moteur.replace(/^export /gm, ''))
}
