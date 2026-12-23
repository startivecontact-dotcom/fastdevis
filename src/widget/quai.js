// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: blue; icon-glyph: subway;

// Quai : prochains passages en Île-de-France, sur l'écran d'accueil ou l'écran verrouillé.
// Pour changer d'arrêt, refaites le widget depuis le site.
const REGLAGE = {}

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
const enGare = ['rer', 'train', 'ter'].includes(ligne.mode)

const heure = (t) => {
  const f = new DateFormatter()
  f.locale = 'fr_FR'
  f.dateFormat = 'HH:mm'
  return f.string(new Date(t))
}
const court = (s) => s.replace(/\s*\([^)]*\)\s*$/, '').replace(/\bSaint(e?)-/g, 'St$1-')

/** Horaires du site ; sans réseau, les derniers reçus tant qu'il reste des passages à venir. */
async function lirePassages() {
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
function pastille(pile, cote) {
  const p = pile.addStack()
  p.centerAlignContent()
  p.size = new Size(ligne.label.length > 2 ? cote * (0.55 * ligne.label.length + 0.3) : cote, cote)
  p.backgroundColor = new Color(ligne.color)
  p.cornerRadius = ['metro', 'rer'].includes(ligne.mode) ? cote / 2 : cote * 0.22
  ecrire(p, ligne.label, Font.boldSystemFont(cote * 0.6), new Color(ligne.text))
}
/** Bandeau blanc de l'écran de quai. */
function bandeau(w, titre, hauteur) {
  const b = w.addStack()
  b.backgroundColor = C.blanc
  b.centerAlignContent()
  b.size = new Size(0, hauteur)
  b.setPadding(0, 12, 0, 12)
  pastille(b, hauteur * 0.64)
  b.addSpacer(8)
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

async function creer() {
  const { liste, message } = await lirePassages()
  const groupes = ranger(liste)
  const w = new ListWidget()
  w.url = `${site}/?arret=${arret}&ligne=${ligne.id}`
  if (cadre.startsWith('accessory')) verrouille(w, groupes, message)
  else {
    w.backgroundColor = C.noir
    w.setPadding(0, 0, 0, 0)
    if (cadre === 'small') petit(w, groupes, message)
    else if (!groupes.length) {
      bandeau(w, nom, 42)
      vide(w, message)
    } else if (groupes.length === 1 && cadre === 'medium') quai(w, groupes[0])
    else tableau(w, groupes, cadre === 'medium' ? 2 : 6)
  }
  // On demande une mise à jour dès le premier départ ; iOS choisit le moment exact.
  const premier = liste.length ? liste[0].at : 0
  w.refreshAfterDate = new Date(Math.max(Date.now() + 60_000, Math.min(premier || Infinity, Date.now() + 5 * 60_000)))
  return w
}

const widget = await creer()
if (config.runsInWidget || config.runsInAccessoryWidget) Script.setWidget(widget)
else await widget.presentMedium()
Script.complete()
