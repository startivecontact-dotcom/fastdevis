// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: blue; icon-glyph: subway;

// Quai : votre trajet en cours, sinon les prochains passages de votre arrêt.
// Ce script doit s'appeler « Quai ». Pour changer d'arrêt, refaites-le depuis le site.
const REGLAGE = {}

// [suivi.js]

const C = {
  encre: new Color('#25303b'),
  bleu: new Color('#005d94'),
  jaune: new Color('#ffd94a'),
  noir: new Color('#000000'),
  blanc: new Color('#ffffff'),
  gris: new Color('#b3c1ce'),
}
const { ligne, vers, nom, arret, site } = REGLAGE
const cadre = config.widgetFamily || 'medium'
const enGare = !!ligne && ['rer', 'train', 'ter'].includes(ligne.mode)

const heure = (t) => {
  const f = new DateFormatter()
  f.locale = 'fr_FR'
  f.dateFormat = 'HH:mm'
  return f.string(new Date(t))
}
const court = (s) => s.replace(/\s*\([^)]*\)\s*$/, '').replace(/\bSaint(e?)-/g, 'St$1-')

/** Horaires du site ; sans réseau, les derniers reçus tant qu'il reste des passages à venir. */
async function lirePassages(arret) {
  const fm = FileManager.local()
  const copie = fm.joinPath(fm.cacheDirectory(), `quai-${arret}.json`)
  let data = null
  let panne = ''
  try {
    const r = new Request(`${site}/api/passages?arret=${arret}`)
    r.timeoutInterval = 12
    const recu = await r.loadJSON()
    if (!recu.departures) throw new Error(recu.error)
    data = recu
    fm.writeString(copie, JSON.stringify(recu))
  } catch (e) {
    panne = 'Horaires indisponibles'
    try {
      if (fm.fileExists(copie)) data = JSON.parse(fm.readString(copie))
    } catch (_) {
      data = null
    }
  }
  return { data, panne }
}
function trier({ data, panne }) {
  const liste = data
    ? data.departures.filter((d) => ligne.ids.includes(d.line) && !d.cancelled && d.at > Date.now() && (!vers.length || vers.includes(d.dest)))
    : []
  return { liste, message: liste.length ? '' : panne || 'Aucun passage annoncé' }
}

/** Une entrée par direction ; en gare, une entrée par train. */
function ranger(liste) {
  if (enGare && vers.length !== 1) return liste.map((d) => ({ dest: d.dest, passages: [d] }))
  const parDest = new Map()
  for (const d of liste) parDest.set(d.dest, [...(parDest.get(d.dest) || []), d])
  return [...parDest].map(([dest, passages]) => ({ dest, passages }))
}

function ecrire(pile, texte, police, couleur, lignes = 1) {
  const t = pile.addText(texte)
  t.font = police
  t.textColor = couleur
  t.lineLimit = lignes
  t.minimumScaleFactor = 0.6
  return t
}
/** Compte à rebours tenu à jour par l'iPhone lui-même, sans recharger le widget. */
function rebours(pile, d, taille, couleur = C.jaune) {
  const t = pile.addDate(new Date(d.at))
  t.applyTimerStyle()
  t.font = Font.boldMonospacedSystemFont(taille)
  t.textColor = couleur
  t.lineLimit = 1
  t.minimumScaleFactor = 0.5
  return t
}
function pastille(pile, cote, ligne) {
  const p = pile.addStack()
  p.centerAlignContent()
  p.size = new Size(ligne.label.length > 2 ? cote * (0.55 * ligne.label.length + 0.3) : cote, cote)
  p.backgroundColor = new Color(ligne.color)
  p.cornerRadius = ['metro', 'rer'].includes(ligne.mode) ? cote / 2 : cote * 0.22
  ecrire(p, ligne.label, Font.boldSystemFont(cote * 0.6), new Color(ligne.text))
}
/** Bandeau blanc de l'écran de quai. */
function bandeau(w, titre, hauteur, badge = ligne) {
  const b = w.addStack()
  b.backgroundColor = C.blanc
  b.centerAlignContent()
  b.size = new Size(0, hauteur)
  b.setPadding(0, 12, 0, 12)
  if (badge) {
    pastille(b, hauteur * 0.64, badge)
    b.addSpacer(8)
  }
  ecrire(b, titre, Font.boldSystemFont(hauteur * 0.44), C.encre)
  b.addSpacer()
}
const suite = (passages) => passages.map((d) => heure(d.at)).join('  ')

function vide(w, message) {
  w.addSpacer()
  const p = w.addStack()
  p.setPadding(0, 12, 0, 12)
  ecrire(p, message, Font.semiboldSystemFont(14), C.gris, 2)
  w.addSpacer()
}

function petit(w, groupes, message) {
  bandeau(w, groupes.length ? court(groupes[0].dest) : nom, 42)
  if (!groupes.length) return vide(w, message)
  const { passages } = groupes[0]
  const p = w.addStack()
  p.layoutVertically()
  p.setPadding(8, 12, 10, 12)
  ecrire(p, nom, Font.mediumSystemFont(12), C.gris)
  p.addSpacer()
  rebours(p, passages[0], 34)
  p.addSpacer()
  ecrire(p, suite(passages.slice(0, 3)), Font.semiboldSystemFont(13), C.blanc)
}

/** Une seule direction : l'écran de quai, avec le 1er et le 2e passage. */
function quai(w, { dest, passages }) {
  bandeau(w, court(dest), 46)
  const corps = w.addStack()
  corps.setPadding(10, 12, 12, 12)
  corps.spacing = 12
  passages.slice(0, 2).forEach((d, i) => {
    const c = corps.addStack()
    c.layoutVertically()
    ecrire(c, `${i ? '2e' : '1er'} passage`, Font.semiboldSystemFont(12), C.blanc)
    c.addSpacer()
    rebours(c, d, 32)
    c.addSpacer()
    ecrire(c, `à ${heure(d.at)}`, Font.mediumSystemFont(13), C.gris)
  })
  corps.addSpacer()
  const reste = passages.slice(2, 5)
  if (!reste.length) return
  const c = corps.addStack()
  c.layoutVertically()
  ecrire(c, 'puis', Font.semiboldSystemFont(12), C.blanc)
  c.addSpacer()
  for (const d of reste) ecrire(c, heure(d.at), Font.semiboldSystemFont(14), C.jaune)
}

/** Plusieurs directions : une rangée chacune. */
function tableau(w, groupes, max) {
  bandeau(w, nom, 42)
  const corps = w.addStack()
  corps.layoutVertically()
  corps.setPadding(4, 12, 8, 12)
  groupes.slice(0, max).forEach(({ dest, passages }) => {
    corps.addSpacer()
    const r = corps.addStack()
    r.centerAlignContent()
    const g = r.addStack()
    g.layoutVertically()
    ecrire(g, court(dest), Font.boldSystemFont(15), C.blanc)
    const d = passages[0]
    const details = enGare ? [heure(d.at), d.mission, d.platform && `voie ${d.platform}`].filter(Boolean).join('  ') : suite(passages.slice(0, 3))
    ecrire(g, details, Font.mediumSystemFont(12), C.gris)
    r.addSpacer()
    const m = r.addStack()
    m.size = new Size(84, 0)
    rebours(m, d, 24).rightAlignText()
  })
  corps.addSpacer()
}

/** Écran verrouillé : iOS impose une seule couleur. */
function verrouille(w, groupes, message) {
  const g = groupes[0]
  if (cadre === 'accessoryInline') {
    ecrire(w, g ? `${ligne.label} ${suite(g.passages.slice(0, 2))}` : message, Font.semiboldSystemFont(14), C.blanc)
    return
  }
  if (cadre === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true
    ecrire(w, ligne.label, Font.boldSystemFont(16), C.blanc).centerAlignText()
    ecrire(w, g ? heure(g.passages[0].at) : '--', Font.semiboldSystemFont(14), C.blanc).centerAlignText()
    return
  }
  ecrire(w, `${ligne.label}  ${g ? court(g.dest) : nom}`, Font.boldSystemFont(14), C.blanc)
  if (!g) return void ecrire(w, message, Font.mediumSystemFont(13), C.blanc)
  rebours(w, g.passages[0], 20, C.blanc)
  ecrire(w, suite(g.passages.slice(0, 3)), Font.mediumSystemFont(12), C.blanc)
}

// ---------- trajet suivi ----------
const disque = FileManager.local()
const FICHIER = disque.joinPath(disque.documentsDirectory(), 'quai-trajet.json')
function lireTrajet() {
  try {
    const f = disque.fileExists(FICHIER) ? JSON.parse(disque.readString(FICHIER)) : null
    return f && f.trip.legs.length ? f : null
  } catch (_) {
    return null
  }
}
const garderTrajet = (f) => disque.writeString(FICHIER, JSON.stringify(f))
const oublierTrajet = () => disque.fileExists(FICHIER) && disque.remove(FICHIER)

/** Position du téléphone, ou rien au bout de 8 secondes : le trajet avance alors selon l'heure. */
function position() {
  Location.setAccuracyToHundredMeters()
  return Promise.race([
    Location.current().then(
      (l) => ({ lat: l.latitude, lon: l.longitude, accuracy: l.horizontalAccuracy, at: Date.now() }),
      () => null,
    ),
    new Promise((ok) => Timer.schedule(8000, false, () => ok(null))),
  ])
}

/** Met le trajet à jour ; rend null une fois l'arrivée passée depuis dix minutes. */
async function suivreTrajet(f) {
  const pos = await position()
  let board = null
  // Deux passes au plus : avancer peut changer l'arrêt où attendre.
  for (let i = 0; i < 2; i++) {
    f = avancer(f, Date.now(), pos, board)
    const utile = arretUtile(f, Date.now())
    if (!utile || (board && board.stop === utile)) break
    board = (await lirePassages(utile)).data
    if (!board) break
  }
  f = avancer(f, Date.now(), pos, board)
  let vue = guider(f, Date.now(), pos, board)
  if (vue.recalcul) {
    const { de, quand } = vue.recalcul
    let trips = []
    try {
      const r = new Request(`${site}/api/trajets?de=${encodeURIComponent(de)}&vers=${encodeURIComponent(f.to.id)}${quand ? `&quand=${quand}` : ''}`)
      r.timeoutInterval = 10
      trips = (await r.loadJSON()).trips || []
    } catch (_) {
      trips = []
    }
    f = recaler(f, trips, Date.now(), f.aboard && !!quand)
    vue = guider(f, Date.now(), pos, board)
  }
  if (vue.phase === 'arrive' && Date.now() - f.at > 10 * 60_000) {
    oublierTrajet()
    return null
  }
  garderTrajet(f)
  return { f, vue }
}

/** Ce que dit le widget : un titre, un compte à rebours, et la suite. */
function resumer({ f, vue }) {
  const p = vue.prochain
  const etroit = cadre === 'small'
  const arrivee = ['Arrivée', heure(vue.arrivee)]
  if (vue.phase === 'arrive') return { titre: 'Vous êtes arrivé', haut: f.to.name, cible: 0, bas: '', cote: [] }
  if (vue.phase === 'bord') {
    const b = vue.bord
    return {
      badge: b.ligne,
      titre: etroit ? b.descendre : `Descendre à ${b.descendre}`,
      haut: `${etroit ? 'Descendre ' : ''}${b.reste > 1 ? `dans ${b.reste} arrêts` : 'au prochain arrêt'}`,
      cible: b.at,
      bas: `vers ${heure(b.at)}`,
      cote: [...(p ? [['Ensuite', heure(p.at), p.line]] : []), arrivee],
    }
  }
  if (!p) return { titre: f.to.name, haut: 'à pied', cible: vue.arrivee, bas: '', cote: [arrivee] }
  const partir = vue.phase === 'marche' && !vue.parti && vue.avance > 60_000
  const pied = `${Math.max(1, Math.round(vue.marche / 60_000))} min`
  return {
    badge: p.line,
    titre: etroit ? court(p.dest) : `vers ${court(p.dest)}`,
    haut: `${p.arret}${p.voie ? `, voie ${p.voie}` : ''}`,
    cible: p.at,
    bas: [heure(p.at), ...vue.suite.filter((t) => t > p.at).slice(0, 2).map(heure)].join('  '),
    cote: [...(partir ? [['Partez à', heure(Date.now() + vue.avance)]] : vue.phase === 'marche' ? [['À pied', pied]] : []), arrivee],
  }
}

function dessinerTrajet(w, etat) {
  const r = resumer(etat)
  if (cadre === 'accessoryInline') return void ecrire(w, r.cible ? `${r.badge ? `${r.badge.label} ` : ''}${heure(r.cible)} ${r.haut}` : r.titre, Font.semiboldSystemFont(14), C.blanc)
  if (cadre === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true
    ecrire(w, r.badge ? r.badge.label : 'Quai', Font.boldSystemFont(16), C.blanc).centerAlignText()
    ecrire(w, heure(r.cible || etat.vue.arrivee), Font.semiboldSystemFont(14), C.blanc).centerAlignText()
    return
  }
  if (cadre === 'accessoryRectangular') {
    ecrire(w, `${r.badge ? `${r.badge.label}  ` : ''}${r.titre}`, Font.boldSystemFont(14), C.blanc)
    if (r.cible) rebours(w, { at: r.cible }, 20, C.blanc)
    ecrire(w, r.haut, Font.mediumSystemFont(12), C.blanc)
    return
  }
  bandeau(w, r.titre, 42, r.badge || null)
  const corps = w.addStack()
  corps.setPadding(10, 12, 12, 12)
  const g = corps.addStack()
  g.layoutVertically()
  ecrire(g, r.haut, Font.semiboldSystemFont(13), C.blanc)
  g.addSpacer()
  if (r.cible) rebours(g, { at: r.cible }, 34)
  g.addSpacer()
  ecrire(g, r.bas, Font.mediumSystemFont(13), C.gris)
  corps.addSpacer()
  if (cadre === 'small') return
  const d = corps.addStack()
  d.layoutVertically()
  r.cote.forEach(([nom, valeur, badge], i) => {
    if (i) d.addSpacer()
    ecrire(d, nom, Font.mediumSystemFont(12), C.gris)
    const l = d.addStack()
    l.centerAlignContent()
    if (badge) {
      pastille(l, 20, badge)
      l.addSpacer(5)
    }
    ecrire(l, valeur, Font.boldSystemFont(17), C.blanc)
  })
  if (cadre !== 'large') return
  const liste = w.addStack()
  liste.layoutVertically()
  liste.setPadding(0, 12, 12, 12)
  etat.vue.etapes.slice(etat.f.step).slice(0, 6).forEach((e) => {
    liste.addSpacer()
    const l = liste.addStack()
    l.centerAlignContent()
    ecrire(l, heure(e.start), Font.semiboldSystemFont(14), C.jaune)
    l.addSpacer(8)
    if (e.ride) {
      pastille(l, 20, e.ride.line)
      l.addSpacer(6)
    }
    ecrire(l, e.ride ? `${e.from} → ${e.to}` : 'À pied', Font.mediumSystemFont(14), C.blanc)
    l.addSpacer()
  })
}

/** iOS choisit le moment exact ; on lui demande le prochain instant qui change l'affichage. */
const actualiser = (w, instant) => (w.refreshAfterDate = new Date(Math.max(Date.now() + 60_000, Math.min(instant || Infinity, Date.now() + 5 * 60_000))))

function widgetTrajet(etat) {
  const w = new ListWidget()
  // Le lien porte le trajet : Safari et l'application installée n'ont pas la même mémoire.
  w.url = `${site}/?suivi=1#trajet=${encodeURIComponent(JSON.stringify(etat.f))}`
  if (!cadre.startsWith('accessory')) {
    w.backgroundColor = C.noir
    w.setPadding(0, 0, 0, 0)
  }
  dessinerTrajet(w, etat)
  const { vue } = etat
  actualiser(w, vue.phase === 'bord' ? vue.bord.at - 60_000 : vue.prochain ? vue.prochain.at + 45_000 : vue.arrivee)
  return w
}

async function widgetArret() {
  const w = new ListWidget()
  const accessoire = cadre.startsWith('accessory')
  if (!accessoire) {
    w.backgroundColor = C.noir
    w.setPadding(0, 0, 0, 0)
  }
  if (!ligne) {
    w.url = site
    if (accessoire) ecrire(w, 'Quai', Font.boldSystemFont(14), C.blanc)
    else {
      bandeau(w, 'Où allez-vous ?', 42)
      vide(w, 'Touchez pour choisir un trajet.')
    }
    return w
  }
  const { liste, message } = trier(await lirePassages(arret))
  const groupes = ranger(liste)
  w.url = `${site}/?arret=${arret}&ligne=${ligne.id}`
  if (accessoire) verrouille(w, groupes, message)
  else if (cadre === 'small') petit(w, groupes, message)
  else if (!groupes.length) {
    bandeau(w, nom, 42)
    vide(w, message)
  } else if (groupes.length === 1 && cadre === 'medium') quai(w, groupes[0])
  else tableau(w, groupes, cadre === 'medium' ? 2 : 6)
  actualiser(w, liste.length ? liste[0].at : 0)
  return w
}

async function demander(titre, message, boutons) {
  const a = new Alert()
  a.title = titre
  a.message = message
  boutons.forEach((b) => a.addAction(b))
  return a.presentAlert()
}
/** Lancé dans l'application : reçoit un trajet du site, ou propose d'arrêter celui en cours. */
async function accueillir() {
  const recu = args.queryParameters && args.queryParameters.trajet
  if (recu) {
    try {
      const f = JSON.parse(recu)
      if (!f.trip.legs.length || !f.to.id) throw new Error()
      garderTrajet(f)
    } catch (_) {
      await demander('Trajet illisible', 'Renvoyez-le depuis le site.', ['OK'])
    }
    return
  }
  if (Script.name() !== 'Quai') await demander('Nommez ce script « Quai »', "C'est ce nom exact qui lui permet de recevoir vos trajets. Touchez le titre du script pour le changer.", ['OK'])
  const f = lireTrajet()
  if (f && (await demander('Trajet en cours', `Vers ${f.to.name}`, ['Continuer', 'Arrêter le suivi'])) === 1) oublierTrajet()
}

const enWidget = config.runsInWidget || config.runsInAccessoryWidget
if (!enWidget) await accueillir()
const trajet = lireTrajet()
const etat = trajet ? await suivreTrajet(trajet) : null
// Première ouverture : iOS demande ici l'accès à la position, dont le widget aura besoin.
if (!enWidget && !trajet) await position()
const widget = etat ? widgetTrajet(etat) : await widgetArret()
if (enWidget) Script.setWidget(widget)
else await widget.presentMedium()
Script.complete()
