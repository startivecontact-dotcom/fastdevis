// Suivi d'un trajet : où en est le voyageur, et quel transport il prend ensuite.
// Ce fichier sert au site ET au widget (il est recopié dans le script) : ni import, ni accès au réseau.

const MIN = 60_000

export const metres = (a, b) => {
  const x = (b[1] - a[1]) * Math.cos((((a[0] + b[0]) / 2) * Math.PI) / 180)
  return Math.hypot(x, b[0] - a[0]) * 111_195
}
const simple = (s) =>
  s
    .replace(/\([^)]*\)/g, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bsaint(e?)\b/g, 'st$1')
    .replace(/[^a-z0-9]/g, '')
/** Marche : détours compris, à allure normale. */
const aPied = (m) => ((m * 1.3) / 1.2) * 1000
const frequent = (ride) => ['metro', 'tram', 'navette', 'cable'].includes(ride.line.mode)
const ici = (pos, now) => (pos && pos.accuracy <= 250 && now - pos.at < 90_000 ? [pos.lat, pos.lon] : null)
const pasParti = (f, now) => f.step === 0 && !f.aboard && now < f.trip.legs[0].start - MIN

/** Place du voyageur le long de la ligne : écart en mètres, et nombre d'arrêts parcourus (avec décimales). */
function lelong(ride, p) {
  let best = null
  for (let i = 0; i + 1 < ride.stops.length; i++) {
    const a = ride.stops[i].pos
    const b = ride.stops[i + 1].pos
    if (!a || !b) return null
    const k = Math.cos((a[0] * Math.PI) / 180)
    const [vx, vy, wx, wy] = [(b[1] - a[1]) * k, b[0] - a[0], (p[1] - a[1]) * k, p[0] - a[0]]
    const t = Math.max(0, Math.min(1, (vx * wx + vy * wy) / (vx * vx + vy * vy || 1)))
    const off = Math.hypot(wx - t * vx, wy - t * vy) * 111_195
    if (!best || off < best.off) best = { off, at: i + t, far: 1500 + metres(a, b) / 4 }
  }
  return best
}

/** Passages du bon transport : même mission en RER, sinon même ligne et même direction. */
function passages(leg, board, depuis, prevu) {
  const { ride } = leg
  if (!board || board.stop !== ride.stop) return []
  const bons = board.departures.filter(
    (d) => d.line === ride.line.id && !d.cancelled && (ride.mission && d.mission ? d.mission === ride.mission : simple(d.dest) === simple(ride.dest)),
  )
  if (!prevu) return bons.filter((d) => d.at >= depuis)
  // Trajet choisi à l'avance : on vise le passage prévu, pas un plus tôt.
  const ecart = (d) => Math.abs(d.at - leg.start)
  const cible = bons.reduce((m, d) => (!m || ecart(d) < ecart(m) ? d : m), null)
  return cible && ecart(cible) < 15 * MIN ? bons.filter((d) => d.at >= cible.at) : []
}

/** Rang du prochain transport à prendre (celui où l'on est déjà ne compte pas). */
export function prochain(f) {
  return f.trip.legs.findIndex((l, i) => l.ride && (i > f.step || (i === f.step && !f.aboard)))
}
/** Arrêt dont il faut lire les passages en direct, s'ils sont utiles maintenant. */
export function arretUtile(f, now) {
  const leg = f.trip.legs[prochain(f)]
  return leg && leg.ride.stop && leg.start - now < 70 * MIN ? leg.ride.stop : ''
}

const passe = (f, at) => ({ ...f, step: f.step + 1, aboard: false, at, dep: undefined, shift: 0 })
const monte = (f, now) => {
  const leg = f.trip.legs[f.step]
  const dep = f.dep && f.dep <= now + 3 * MIN ? f.dep : Math.min(now, Math.max(leg.start, f.at))
  return { ...f, aboard: true, at: dep, shift: dep - leg.start, dep: undefined }
}
/** Correction à la main : elle prime sur la position pendant deux minutes. */
export function corriger(f, geste, now) {
  const m = { ...f, manual: now }
  if (geste === 'monte') return monte(m, now)
  if (geste === 'suite') return passe(m, now)
  // rate : on repart de la même attente, avec le passage suivant
  return { ...m, aboard: false, at: now, dep: undefined, apres: now + 30_000 }
}

/** Fait avancer le trajet selon la position, ou selon l'heure quand elle manque. Rend `f` tel quel si rien ne change. */
export function avancer(f, now, pos, board) {
  if (f.manual && now - f.manual < 2 * MIN) return f
  const p = ici(pos, now)
  const flou = Math.max(250, p ? pos.accuracy : 0)
  let s = f
  for (let tour = 0; tour < 40; tour++) {
    const leg = s.trip.legs[s.step]
    if (!leg) break
    const duree = leg.end - leg.start
    if (!leg.ride) {
      const debut = s.step ? s.at : Math.max(s.at, leg.start)
      // Correspondance : la position est trop floue sous terre, la durée prévue est plus sûre.
      const correspondance = s.step > 0 && s.step < s.trip.legs.length - 1 && duree < 5 * MIN
      const suivant = s.trip.legs[s.step + 1]
      const loin = p && suivant && suivant.ride && now > suivant.start - 3 * MIN ? lelong(suivant.ride, p) : null
      const enRoute = loin && loin.at > 1 && loin.off < 400
      const arrive = p && leg.pos && !correspondance ? metres(p, leg.pos) <= Math.max(70, Math.min(pos.accuracy, 150)) : now >= debut + duree
      if (!arrive && !enRoute) break
      s = passe(s, p ? now : Math.min(now, debut + duree))
      continue
    }
    const { stops } = leg.ride
    const ou = p && lelong(leg.ride, p)
    if (!s.aboard) {
      if (ou) {
        const quai = metres(p, stops[0].pos)
        if (quai > flou && ou.off < 400 && ou.at > 0.15 && now > leg.start - 3 * MIN) {
          s = monte(s, now)
          continue
        }
      } else if (now > (s.dep || Math.max(leg.start, s.at)) + 40_000) {
        s = monte(s, now)
        continue
      }
      // On retient le passage attendu : une fois l'heure passée, on saura que le voyageur est monté dedans.
      const vise = passages(leg, board, Math.max(now - 20_000, s.apres || 0), pasParti(s, now))[0]
      if (vise && vise.at !== s.dep && (ou || !s.dep || s.dep > now)) s = { ...s, dep: vise.at }
      break
    }
    const fin = leg.end + (s.shift || 0)
    const descendu = ou ? metres(p, stops[stops.length - 1].pos) <= flou && now > s.at + duree / 3 : now >= fin
    if (!descendu) break
    s = passe(s, ou ? now : Math.min(now, fin))
  }
  return s
}

const heureParis = (t) => new Date(t).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).replace(/[-:]/g, '').replace(' ', 'T').slice(0, 13)

/** Tout ce qu'il faut afficher maintenant. */
export function guider(f, now, pos, board) {
  const { legs } = f.trip
  const leg = legs[f.step]
  if (!leg) return { phase: 'arrive', arrivee: f.at, etapes: legs, suite: [] }
  const p = ici(pos, now)
  const rang = prochain(f)
  const vise = legs[rang]
  const tot = pasParti(f, now)

  // Temps qu'il reste à marcher avant le prochain quai, ou avant l'arrivée.
  let marche = 0
  if (!leg.ride) {
    const duree = leg.end - leg.start
    const bout = p && leg.pos ? metres(p, leg.pos) : null
    marche = f.step && duree < 5 * MIN && rang >= 0 ? Math.max(0, f.at + duree - now) : bout !== null ? Math.min(aPied(bout), duree * 3) : tot ? duree : Math.max(0, Math.max(f.at, leg.start) + duree - now)
  } else if (!f.aboard && p && leg.ride.stops[0].pos) {
    const bout = metres(p, leg.ride.stops[0].pos)
    if (bout > Math.max(250, pos.accuracy)) marche = aPied(bout)
  }

  let t = now
  let casse = false
  let suite = []
  const etapes = legs.map((l, i) => {
    if (i < f.step) return l
    const duree = l.end - l.start
    let start = t
    if (!l.ride) t += i === f.step ? marche : duree
    else if (i === f.step && f.aboard) {
      start = l.start + (f.shift || 0)
      t = Math.max(now, start + duree)
    } else {
      const pret = i === f.step ? t + marche : t
      if (i === rang) suite = passages(l, board, Math.max(pret - 20_000, f.apres || 0), tot)
      const trouve = i === rang && suite.length
      // Sans temps réel : l'heure prévue si elle tient encore, sinon quelques minutes d'attente en métro.
      const tient = l.start >= pret - 30_000 && l.start >= (f.apres || 0)
      start = trouve ? suite[0].at : tient ? l.start : frequent(l.ride) ? pret + 3 * MIN : l.start
      if (!trouve && !tient && !frequent(l.ride)) casse = true
      t = Math.max(start, pret) + duree
    }
    return { ...l, start, end: t }
  })
  // Tant qu'on n'est pas parti, la marche se cale sur le premier transport.
  const avance = !leg.ride && rang >= 0 ? etapes[rang].start - now - marche : 0
  if (!leg.ride && f.step === 0) etapes[0] = { ...etapes[0], start: now + Math.max(0, avance), end: now + Math.max(0, avance) + marche }

  const ou = f.aboard && p ? lelong(leg.ride, p) : null
  const perdu = !!ou && ou.off > ou.far
  const phase = f.aboard ? 'bord' : !leg.ride || marche > 0 ? 'marche' : 'attente'
  const vue = {
    phase,
    arrivee: t,
    etapes,
    suite: suite.map((d) => d.at).slice(0, 4),
    marche,
    /** temps devant soi avant de devoir partir, puis d'avance une fois en chemin */
    avance,
    parti: f.step > 0 || f.aboard || !!leg.ride || now > leg.start,
  }
  if (vise) {
    const d = suite[0]
    vue.prochain = { ...vise.ride, arret: vise.from, at: etapes[rang].start, direct: !!d, voie: d && d.platform, retard: (d && d.late) || 0, quai: !!(d && d.atStop) }
  }
  if (f.aboard) {
    const { stops } = leg.ride
    const fin = etapes[f.step].end
    // Sans position, l'horaire dit où en est le véhicule.
    const faits = ou && !perdu ? ou.at + 0.1 : stops.filter((s) => s.at + (f.shift || 0) <= now).length - 1
    const suivant = Math.min(stops.length - 1, Math.max(0, Math.floor(faits)) + 1)
    vue.bord = { ligne: leg.ride.line, dest: leg.ride.dest, descendre: leg.to, at: fin, reste: stops.length - suivant, suivant: stops[suivant].name }
  }
  if ((casse || perdu) && now - (f.calcul || 0) > 2 * MIN) {
    const point = (q) => `${q[1].toFixed(4)};${q[0].toFixed(4)}`
    if (f.aboard && !perdu && leg.pos) vue.recalcul = { de: point(leg.pos), quand: heureParis(etapes[f.step].end + MIN) }
    else if (p) vue.recalcul = { de: point(p) }
    else if (vise && vise.ride.stop) vue.recalcul = { de: vise.ride.stop }
  }
  return vue
}

/** Remplace la suite du trajet par le meilleur nouveau calcul ; le véhicule où l'on est reste la première étape. */
export function recaler(f, trips, now, enCours) {
  const best = trips.reduce((m, t) => (!m || t.end < m.end ? t : m), null)
  if (!best) return { ...f, calcul: now }
  const legs = enCours ? [f.trip.legs[f.step], ...best.legs] : best.legs
  const garde = enCours ? { aboard: true, at: f.at, shift: f.shift } : { aboard: false, at: now, shift: 0 }
  return { ...f, ...garde, trip: { ...best, legs }, step: 0, dep: undefined, apres: undefined, manual: undefined, calcul: now }
}
