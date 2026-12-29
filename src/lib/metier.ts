import { jour, plus, suivante } from './dates.ts'
import { change, cree, liste, modifie, newId, session, un } from './store.ts'
import type { Client, Data, Membre, Message, Objectif, Op, Point, Projet, Status, Tache, Temps } from './types.ts'

export const membres = () => liste('membre').filter((m) => !m.data.out)
export const nom = (id?: string | null) => (id === 'client' ? 'Le client' : (un('membre', id)?.data.name ?? 'Ancien membre'))
/** Un message en une ligne, même sans texte. */
export const resume = (m: Message) => m.data.text || (m.data.fichiers?.[0]?.type.startsWith('audio/') ? 'Message vocal' : 'Fichier')
export const projets = () => liste('projet').filter((p) => !p.data.archived).sort((a, b) => a.at - b.at)
export const ouvertes = () => liste('tache').filter((t) => t.data.status !== 'fait' && !(t.data.projet && !visible(t.data.projet)))
const visible = (id: string) => {
  const p = un('projet', id)
  return !!p && !p.data.archived
}

/** Plus c'est urgent et proche, plus c'est haut. */
export const ordre = (a: Tache, b: Tache) =>
  (a.data.due ?? '9999').localeCompare(b.data.due ?? '9999') || b.data.prio - a.data.prio || a.data.pos - b.data.pos

export function creeTache(d: Partial<Data['tache']> & { title: string }) {
  return cree('tache', { status: 'a-faire', prio: 0, who: [], pos: -Date.now(), projet: null, due: null, ...d })
}
export function statut(t: Tache, status: Status) {
  if (t.data.status === status) return
  const fini = status === 'fait'
  const ops: Op[] = [{ id: t.id, kind: 'tache', set: { status, doneAt: fini ? Date.now() : null, doneBy: fini ? session().moi : null, ...(fini ? { block: null } : t.data.accord ? { accord: null } : {}) } }]
  if (fini && t.data.repeat) {
    const today = jour()
    let due = suivante(t.data.due ?? today, t.data.repeat)
    while (due < today) due = suivante(due, t.data.repeat)
    // L'identifiant dépend de la date : si deux personnes cochent en même temps, une seule suite est créée.
    const id = `${t.id.split('+')[0]}+${due}`
    if (!un('tache', id)) {
      ops.push({ id, kind: 'tache', set: { ...t.data, status: 'a-faire', due, doneAt: null, doneBy: null, block: null, accord: null }, del: false })
      for (const e of liste('etape').filter((x) => x.data.de === t.id)) ops.push({ id: `${id}+${e.id}`.slice(0, 80), kind: 'etape', set: { ...e.data, de: id, done: false }, del: false })
    }
  }
  change(ops)
}
export const avancement = (p: string) => {
  const l = liste('tache').filter((t) => t.data.projet === p)
  const fait = l.filter((t) => t.data.status === 'fait').length
  return { total: l.length, fait, part: l.length ? fait / l.length : 0 }
}
export const etapes = (de: string, type?: 'decision') => liste('etape').filter((e) => e.data.de === de && e.data.type === type).sort((a, b) => a.data.pos - b.data.pos)

// --- Discussions ---------------------------------------------------------------

/** 'equipe', l'identifiant d'un projet, ou celui d'une tâche. */
export const canal = (m: Message) => m.data.tache_de ?? m.data.projet ?? 'equipe'
export const messages = (c: string) => liste('message').filter((m) => canal(m) === c).sort((a, b) => a.at - b.at)
const lu = () => (un('lu', `lu-${session().moi}`)?.data ?? {}) as Record<string, number>
export const nonLus = (c: string) => {
  const { moi } = session()
  const t = lu()[`c/${c}`] ?? un('membre', moi)?.at ?? 0
  return liste('message').filter((m) => canal(m) === c && m.by !== moi && m.at > t).length
}
export function marque(k: string) {
  const id = `lu-${session().moi}`
  change([{ id, kind: 'lu', set: { [k]: Date.now() } }])
}
export const cite = (text: string, id: string) => text.toLowerCase().includes(`@${nom(id).toLowerCase()}`)

export interface Avis {
  id: string
  at: number
  by: string
  texte: string
  detail: string
  lien: string
}
/** Ce qui me concerne : on me cite, on commente ma tâche, on me confie une tâche. */
export function avis(): { liste: Avis[]; neufs: number } {
  const { moi } = session()
  const out: Avis[] = []
  for (const m of liste('message')) {
    if (m.by === moi) continue
    const t = un('tache', m.data.tache_de)
    const mine = t && (t.by === moi || t.data.who.includes(moi))
    if (cite(m.data.text, moi)) out.push({ id: m.id, at: m.at, by: m.by, texte: 'vous a cité', detail: resume(m), lien: t ? `tache/${t.id}` : `discussions/${canal(m)}` })
    else if (mine) out.push({ id: m.id, at: m.at, by: m.by, texte: `a commenté « ${t.data.title} »`, detail: resume(m), lien: `tache/${t.id}` })
  }
  for (const t of liste('tache')) {
    if (t.by !== moi && t.data.who.includes(moi)) out.push({ id: t.id, at: t.at, by: t.by, texte: 'vous a confié une tâche', detail: t.data.title, lien: `tache/${t.id}` })
    if (t.by === moi && t.data.doneAt && t.data.doneBy !== moi) out.push({ id: `${t.id}f`, at: t.data.doneAt, by: t.data.doneBy ?? '', texte: 'a terminé', detail: t.data.title, lien: `tache/${t.id}` })
  }
  out.sort((a, b) => b.at - a.at)
  const vu = lu().avis ?? un('membre', moi)?.at ?? 0
  return { liste: out.slice(0, 40), neufs: out.filter((a) => a.at > vu).length }
}

export interface Trace {
  id: string
  at: number
  by: string
  verbe: string
  quoi: string
  lien: string
  projet?: string | null
}
export function activite(projet?: string): Trace[] {
  const out: Trace[] = []
  for (const t of liste('tache')) {
    if (t.data.doneAt) out.push({ id: `${t.id}f`, at: t.data.doneAt, by: t.data.doneBy ?? t.by, verbe: 'a terminé', quoi: t.data.title, lien: `tache/${t.id}`, projet: t.data.projet })
    else out.push({ id: t.id, at: t.at, by: t.by, verbe: 'a ajouté', quoi: t.data.title, lien: `tache/${t.id}`, projet: t.data.projet })
  }
  for (const p of liste('point')) if (p.data.done) out.push({ id: p.id, at: p.data.done, by: p.by, verbe: 'a clos le point', quoi: p.data.title, lien: `point/${p.id}`, projet: p.data.projet })
  for (const p of liste('projet')) out.push({ id: p.id, at: p.at, by: p.by, verbe: 'a créé le projet', quoi: p.data.name, lien: `projet/${p.id}`, projet: p.id })
  const tri = out.filter((t) => !projet || t.projet === projet).sort((a, b) => b.at - a.at)
  // Dix tâches ajoutées d'un coup ne font qu'une nouvelle.
  const groupes: (Trace & { n: number })[] = []
  for (const t of tri) {
    const g = groupes.at(-1)
    if (g && t.verbe === 'a ajouté' && g.verbe === t.verbe && g.by === t.by && g.projet === t.projet && g.at - t.at < 600_000) {
      g.n++
      g.quoi = `${g.n} tâches`
      if (t.projet) g.lien = `projet/${t.projet}`
    } else groupes.push({ ...t, n: 1 })
  }
  return groupes
}

// --- Points --------------------------------------------------------------------

export const points = (projet?: string) => liste('point').filter((p) => projet === undefined || p.data.projet === projet).sort((a, b) => a.data.date.localeCompare(b.data.date))
export const aVenir = (projet?: string) => points(projet).filter((p) => !p.data.done)

/** Ce qui s'est passé depuis le point précédent du même projet (ou depuis 7 jours). */
export function bilan(p: Point) {
  const avant = points(p.data.projet ?? undefined).filter((x) => x.id !== p.id && x.data.done && x.data.date <= p.data.date).at(-1)
  const depuis = avant?.data.done ?? new Date(plus(p.data.date, -7)).getTime()
  const jusqua = p.data.done ?? Infinity
  const l = liste('tache').filter((t) => (p.data.projet ? t.data.projet === p.data.projet : true))
  const today = jour()
  return {
    faites: l.filter((t) => t.data.doneAt && t.data.doneAt > depuis && t.data.doneAt <= jusqua),
    retard: l.filter((t) => t.data.status !== 'fait' && t.data.due && t.data.due < today).sort(ordre),
    bloquees: l.filter((t) => t.data.status !== 'fait' && t.data.block),
    valider: l.filter((t) => t.data.status === 'a-valider'),
  }
}
export function compteRendu(p: Point) {
  const decisions = etapes(p.id, 'decision')
  const actions = liste('tache').filter((t) => t.data.point === p.id)
  const bloc = (titre: string, l: string[]) => (l.length ? `\n\n${titre}\n${l.map((x) => `• ${x}`).join('\n')}` : '')
  return (
    `Compte rendu : ${p.data.title}` +
    bloc('Décisions', decisions.map((d) => d.data.title)) +
    bloc('À faire', actions.map((t) => [t.data.title, t.data.who.map(nom).join(', ')].filter(Boolean).join(' · '))) +
    (p.data.notes?.trim() ? `\n\nNotes\n${p.data.notes.trim()}` : '')
  )
}
export function clore(p: Point) {
  const ops: Op[] = [
    { id: p.id, kind: 'point', set: { done: Date.now() } },
    { id: newId(), kind: 'message', set: { text: compteRendu(p), projet: p.data.projet ?? null, point: p.id } },
  ]
  if (p.data.repeat) {
    let date = suivante(p.data.date, p.data.repeat)
    while (date.slice(0, 10) <= jour()) date = suivante(date, p.data.repeat)
    const id = `${p.id.split('+')[0]}+${date.slice(0, 10)}`
    if (!un('point', id)) {
      ops.push({ id, kind: 'point', set: { ...p.data, date, done: null, notes: '' }, del: false })
      // Les sujets non traités passent au point suivant.
      for (const e of etapes(p.id).filter((x) => !x.data.done)) ops.push({ id: `${id}+${e.id}`.slice(0, 80), kind: 'etape', set: { ...e.data, de: id }, del: false })
    }
  }
  change(ops)
}

export const agendaFichier = (p: Point) => {
  const c = (s: string) => s.replace(/[-:]/g, '')
  const d = new Date(p.data.date)
  const fin = new Date(d.getTime() + p.data.duree * 60_000)
  const loc = (x: Date) => `${c(jour(x))}T${String(x.getHours()).padStart(2, '0')}${String(x.getMinutes()).padStart(2, '0')}00`
  const t = (s: string) => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n')
  const regle = { jour: 'DAILY', semaine: 'WEEKLY', mois: 'MONTHLY' }
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Startive//Projets//FR', 'BEGIN:VEVENT', `UID:${p.id}@startive`,
    `DTSTAMP:${c(new Date().toISOString().slice(0, 19))}Z`, `DTSTART:${loc(d)}`, `DTEND:${loc(fin)}`, `SUMMARY:${t(p.data.title)}`,
    ...(p.data.lien ? [`LOCATION:${t(p.data.lien)}`] : []), ...(p.data.repeat ? [`RRULE:FREQ=${regle[p.data.repeat]}`] : []),
    'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Rappel', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n')
}

// --- Projets -------------------------------------------------------------------

export const MODELES: { id: string; nom: string; aide: string; taches: string[] }[] = [
  { id: 'vide', nom: 'Vide', aide: 'Je pars de zéro', taches: [] },
  {
    id: 'saas',
    nom: 'Lancer un SaaS',
    aide: 'De l’idée aux premiers clients',
    taches: ['Écrire le problème en une phrase', 'En parler à 5 clients possibles', 'Regarder 3 concurrents et leurs prix', 'Choisir les 3 fonctions de la première version', 'Dessiner les écrans', 'Réserver le nom de domaine', 'Construire la première version', 'Installer le paiement', 'Préparer les mentions légales et la confidentialité', 'Faire tester à 3 personnes', 'Corriger les retours', 'Mettre en ligne', 'Trouver les 10 premiers clients'],
  },
  {
    id: 'site',
    nom: 'Site pour un client',
    aide: 'Du devis à la mise en ligne',
    taches: ['Envoyer le devis', 'Recevoir l’acompte', 'Réunir textes, photos et logo', 'Proposer la maquette', 'Faire valider la maquette', 'Construire le site', 'Relire sur téléphone', 'Mettre en ligne', 'Former le client', 'Envoyer la facture finale'],
  },
  {
    id: 'pub',
    nom: 'Campagne de pub',
    aide: 'Meta et Google Ads',
    taches: ['Définir l’objectif et le budget', 'Obtenir les accès aux comptes', 'Préparer la vidéo et les textes', 'Configurer le suivi des conversions', 'Lancer la campagne', 'Vérifier après 48 h', 'Envoyer le bilan au client'],
  },
]
export function creeProjet(d: Data['projet'], modele: string) {
  const id = newId()
  const taches = MODELES.find((m) => m.id === modele)?.taches ?? []
  change([
    { id, kind: 'projet', set: d },
    ...taches.map((title, i): Op => ({ id: newId(), kind: 'tache', set: { title, status: 'a-faire', prio: 0, who: [], pos: i, projet: id, due: null } })),
  ])
  return id
}
export const equipeDe = (p: Projet): Membre[] => {
  const ids = new Set(liste('tache').filter((t) => t.data.projet === p.id && t.data.status !== 'fait').flatMap((t) => t.data.who))
  return membres().filter((m) => ids.has(m.id))
}
export const enTache = (m: Message) => {
  const id = creeTache({ title: m.data.text.replace(/\s+/g, ' ').trim().slice(0, 120) || `${resume(m)} de ${nom(m.by)}`, projet: m.data.projet ?? null, note: m.data.text.length > 120 ? m.data.text : '' })
  modifie(m, { tache: id })
  return id
}

// --- Clients -------------------------------------------------------------------

export const euros = (n: number) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: Number.isInteger(n) ? 0 : 2 })
export const clients = () => liste('client').sort((a, b) => a.data.pos - b.data.pos)
export const suiviActif = (c: Client) => c.data.etat !== 'paye' && c.data.etat !== 'perdu'
export const aRelancer = () => {
  const today = jour()
  const { moi } = session()
  return liste('client').filter((c) => suiviActif(c) && c.data.relance && c.data.relance <= today && (!c.data.who?.length || c.data.who.includes(moi)))
}
export const reste = (c: Client) => Math.max(0, (c.data.montant ?? 0) - (c.data.recu ?? 0))
/** Changer d'étape ajuste ce qui va avec : tout est reçu quand c'est payé. */
export const etapeClient = (c: Client, etat: Client['data']['etat']) =>
  modifie(c, { etat, ...(etat === 'paye' ? { recu: c.data.montant ?? null } : {}), ...(etat === 'paye' || etat === 'perdu' ? { relance: null } : {}) })

// --- Objectifs -----------------------------------------------------------------

const chiffre = (p: Projet, m: string, k: string) => Number(p.data[`k/${m}/${k}`] ?? 0)
export const atteint = (o: Objectif) => (o.data.source ? liste('projet').reduce((n, p) => n + chiffre(p, o.data.mois, o.data.source!), 0) : o.data.fait)
export const objectifs = (m: string) => liste('objectif').filter((o) => o.data.mois === m).sort((a, b) => a.at - b.at)

// --- Temps passé ----------------------------------------------------------------

export const chrono = () => liste('temps').find((t) => t.data.who === session().moi && t.data.debut) ?? null
export const minutes = (t: Temps) => (t.data.debut ? Math.max(0, Math.floor((Date.now() - t.data.debut) / 60_000)) : t.data.min)
export const duree = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}`)
export function arrete() {
  const c = chrono()
  if (!c) return 0
  const min = Math.min(24 * 60, Math.max(1, Math.round((Date.now() - c.data.debut!) / 60_000)))
  modifie(c, { min, debut: null })
  return min
}
export function demarre(t: Tache) {
  arrete()
  cree('temps', { who: session().moi, date: jour(), min: 0, tache: t.id, projet: t.data.projet ?? null, debut: Date.now() })
}
/** Le temps suit la tâche si elle change de projet. */
export const tempsDuProjet = (p: string, m?: string) =>
  liste('temps').filter((t) => (un('tache', t.data.tache)?.data.projet ?? t.data.projet) === p && (!m || t.data.date.startsWith(m)))
export const somme = (l: Temps[]) => l.reduce((n, t) => n + minutes(t), 0)
