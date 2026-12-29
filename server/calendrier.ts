type I = { id: string; kind: string; data: Record<string, any>; at: number | string }

const c = (s: string) => s.replace(/[-:]/g, '')
const t = (s: unknown) => String(s ?? '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n')
/** Une ligne d'agenda ne dépasse pas 75 octets : la suite va à la ligne avec une espace. */
function plie(l: string) {
  const out: string[] = []
  let cur = ''
  for (const ch of l) {
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = '' }
    cur += ch
  }
  return [...out, cur].join('\r\n ')
}
const ZONE = [
  'BEGIN:VTIMEZONE', 'TZID:Europe/Paris',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST', 'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET', 'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE',
]
const REGLE: Record<string, string> = { jour: 'DAILY', semaine: 'WEEKLY', mois: 'MONTHLY' }

/** Les points de l'équipe, et les tâches datées de ce membre. */
export function calendrier(items: I[], moi: string, site: string) {
  const projet = (id?: string) => items.find((i) => i.kind === 'projet' && i.id === id)?.data
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Startive//Projets//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Startive', 'X-WR-TIMEZONE:Europe/Paris', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', ...ZONE]
  const evt = (i: I, corps: string[]) => l.push('BEGIN:VEVENT', `UID:${i.id}@startive`, `DTSTAMP:${c(new Date(Number(i.at)).toISOString().slice(0, 19))}Z`, ...corps, 'END:VEVENT')
  for (const i of items) {
    const d = i.data
    const p = projet(d.projet)
    if (p?.archived) continue
    if (i.kind === 'point' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(d.date)) {
      const fin = new Date(Date.parse(`${d.date.slice(0, 16)}:00Z`) + (Number(d.duree) || 30) * 60_000).toISOString().slice(0, 19)
      evt(i, [
        `DTSTART;TZID=Europe/Paris:${c(d.date.slice(0, 16))}00`, `DTEND;TZID=Europe/Paris:${c(fin)}`, `SUMMARY:${t(p ? `${d.title} · ${p.name}` : d.title)}`, `URL:${site}/#/point/${i.id}`,
        ...(d.lien ? [`LOCATION:${t(d.lien)}`] : []), ...(d.repeat && !d.done && REGLE[d.repeat] ? [`RRULE:FREQ=${REGLE[d.repeat]}`] : []),
      ])
    }
    if (i.kind === 'tache' && d.status !== 'fait' && d.who?.includes(moi) && /^\d{4}-\d\d-\d\d$/.test(d.due ?? ''))
      evt(i, [`DTSTART;VALUE=DATE:${c(d.due)}`, `SUMMARY:${t(d.title)}`, 'TRANSP:TRANSPARENT', `URL:${site}/#/tache/${i.id}`, ...(p ? [`DESCRIPTION:${t(p.name)}`] : [])])
  }
  return [...l, 'END:VCALENDAR', ''].map(plie).join('\r\n')
}
