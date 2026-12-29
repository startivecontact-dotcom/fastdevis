import { jour, plus } from './dates.ts'
import { MODELES } from './metier.ts'
import type { Data, Item, Kind } from './types.ts'

/** Exemple fictif, pour découvrir l'outil avant de relier la base. */
export function graine(): Item[] {
  const out: Item[] = []
  const now = Date.now()
  const H = 3_600_000
  const t = jour()
  let n = 0
  const add = <K extends Kind>(kind: K, data: Data[K], by = 'moi', at = now - 24 * H, id = `d${++n}`) => (out.push({ id, kind, data, del: false, by, at } as Item), id)
  add('membre', { name: 'Alex', color: 0, role: 'chef' }, 'moi', now - 900 * H, 'moi')
  add('membre', { name: 'Léa', color: 3, role: 'membre' }, 'lea', now - 800 * H, 'lea')
  add('membre', { name: 'Karim', color: 5, role: 'membre' }, 'karim', now - 800 * H, 'karim')

  const resa = add('projet', { name: 'Réservation en ligne', color: 0, pitch: 'Les salons prennent leurs rendez-vous sans téléphone', stage: 'construction', due: plus(t, 32), links: [{ nom: 'Maquettes', url: 'https://www.figma.com/' }], notes: 'Première version : agenda, rappel par SMS, paiement d’un acompte.' }, 'moi', now - 300 * H)
  const pub = add('projet', { name: 'Campagne restaurant', color: 3, pitch: 'Remplir la salle pour la réouverture', stage: 'test', partage: 'demo'.repeat(8), mot: 'La vidéo est prête, il nous faut votre accord pour lancer les annonces.' }, 'lea', now - 200 * H)
  const avis = add('projet', { name: 'Avis clients', color: 5, pitch: 'Demander un avis au bon moment', stage: 'idee' }, 'karim', now - 100 * H)
  const site = add('projet', { name: 'Site formations', color: 2, pitch: 'Vendre les places des ateliers', stage: 'en-ligne' }, 'moi', now - 700 * H)
  const m = t.slice(0, 7)
  Object.assign(out.find((i) => i.id === site)!.data, { [`k/${m}/ca`]: 1400, [`k/${m}/frais`]: 220, [`k/${m}/clients`]: 7 })

  let pos = 0
  const tache = (title: string, projet: string | null, o: Partial<Data['tache']> = {}, by = 'moi', at = now - 60 * H) =>
    add('tache', { title, projet, status: 'a-faire', prio: 0, who: [], pos: ++pos * 1000, due: null, ...o }, by, at)
  const fini = (title: string, projet: string, who: string, h: number) => tache(title, projet, { status: 'fait', who: [who], doneAt: now - h * H, doneBy: who }, 'moi', now - 250 * H)

  const paie = tache('Installer le paiement de l’acompte', resa, { status: 'en-cours', who: ['moi'], prio: 1, due: t, tags: ['paiement'] })
  tache('Valider le devis de l’hébergement', resa, { who: ['moi'], due: plus(t, -1), prio: 2 }, 'lea')
  const ecran = tache('Dessiner l’écran de réservation', resa, { status: 'a-valider', who: ['lea'], due: t, tags: ['design'] })
  tache('Rappel par SMS la veille', resa, { who: ['karim'], due: plus(t, 5), block: 'On attend l’accès au service d’envoi' })
  tache('Tester avec trois salons', resa, { who: ['moi', 'lea'], due: plus(t, 4) })
  tache('Écrire la page de tarifs', resa, { prio: 1 })
  fini('Réserver le nom de domaine', resa, 'karim', 30)
  fini('Choisir les trois fonctions de départ', resa, 'moi', 80)
  tache('Monter la vidéo de l’ouverture', pub, { status: 'a-valider', client: true, apercu: 'https://www.youtube.com/', who: ['lea'], due: plus(t, 2), tags: ['vidéo'] }, 'lea')
  tache('Relire les textes des annonces', pub, { client: true, who: ['moi'], due: plus(t, 1) }, 'lea')
  tache('Envoyer le bilan au client', pub, { who: ['lea'], due: plus(t, 7), repeat: 'semaine' })
  const acces = fini('Obtenir les accès aux comptes', pub, 'lea', 5)
  Object.assign(out.find((i) => i.id === acces)!.data, { client: true })
  tache('En parler à cinq commerçants', avis, { who: ['karim'] }, 'karim')
  tache('Répondre aux questions reçues', site, { who: ['moi'], due: plus(t, 6), repeat: 'semaine' })
  for (const x of MODELES[1].taches.slice(9, 12)) fini(x, site, 'moi', 400)
  ;[['Créer le compte de paiement', true], ['Tester avec une vraie carte', false], ['Prévoir le remboursement', false]].forEach(([title, done], i) => add('etape', { de: paie, title: title as string, done: done as boolean, pos: i }))

  add('message', { text: 'La maquette de réservation est prête, dites-moi ce que vous en pensez.', projet: resa, 'r/👍/karim': true, 'r/🎉/moi': true }, 'lea', now - 27 * H)
  add('message', { text: 'Très clair. On ajoute le choix du coiffeur dès cet écran ?', projet: resa }, 'karim', now - 26 * H)
  add('message', { text: 'Oui, et on garde trois étapes maximum.', projet: resa, pin: true }, 'moi', now - 25 * H)
  add('message', { text: '@Alex il me manque juste ton retour sur les couleurs.', projet: resa }, 'lea', now - 1.2 * H)
  add('message', { text: 'Le client valide la vidéo demain matin.', projet: pub }, 'lea', now - 3 * H)
  add('message', { text: 'Bienvenue ici ! On arrête les groupes éparpillés, tout se passe sur cet outil.', projet: null }, 'moi', now - 48 * H)
  add('message', { text: 'J’ai mis deux versions du bouton, laquelle tu préfères ?', projet: resa, tache_de: ecran }, 'lea', now - 2 * H)
  add('lu', { [`c/${pub}`]: now, 'c/equipe': now, avis: now - 10 * H }, 'moi', now, 'lu-moi')

  const p = add('point', { title: 'Point de la semaine', date: `${plus(t, 1)}T10:00`, duree: 30, projet: resa, repeat: 'semaine', lien: '', notes: '', done: null }, 'moi')
  ;['Retour des salons testés', 'Prix de lancement'].forEach((title, i) => add('etape', { de: p, title, done: false, pos: i }))

  // Rubriques ajoutées ensuite : des identifiants à part, pour compléter une démo déjà commencée.
  const plusTard = <K extends Kind>(id: string, kind: K, data: Data[K], by = 'moi', h = 24) => add(kind, data, by, now - h * H, `x-${id}`)
  plusTard('c1', 'client', { name: 'Restaurant Le Comptoir', contact: 'Nadia', tel: '06 00 00 00 00', email: 'contact@exemple.fr', etat: 'signe', montant: 1200, recu: 400, who: ['lea'], projet: pub, relance: plus(t, 3), pos: 1 })
  plusTard('c2', 'client', { name: 'Salon Pauline', etat: 'devis', montant: 850, mensuel: 40, who: ['moi'], relance: t, note: 'Veut la réservation en ligne avant l’été.', pos: 2 })
  plusTard('c3', 'client', { name: 'Garage du Port', etat: 'contact', who: ['karim'], relance: plus(t, 2), pos: 3 })
  plusTard('c4', 'client', { name: 'Studio Lumen', etat: 'paye', montant: 600, recu: 600, who: ['moi'], projet: site, pos: 4 })
  plusTard('i1', 'idee', { title: 'Offrir le premier mois aux salons qui parrainent', etat: 'ouverte', projet: resa, 'v/moi': true, 'v/lea': true, 'v/karim': true }, 'karim', 40)
  plusTard('i2', 'idee', { title: 'Une app pour gérer les pourboires', etat: 'ouverte', 'v/lea': true }, 'lea', 20)
  plusTard('i3', 'idee', { title: 'Faire une vidéo par semaine sur nos coulisses', etat: 'ouverte', 'v/moi': true, 'v/lea': true }, 'moi', 60)
  plusTard('o1', 'objectif', { title: 'Revenus', mois: m, cible: 2000, fait: 0, source: 'ca' })
  plusTard('o2', 'objectif', { title: 'Commerçants appelés', mois: m, cible: 20, fait: 13, source: null })
  plusTard('h1', 'temps', { who: 'moi', date: t, min: 95, tache: paie, projet: resa })
  plusTard('h2', 'temps', { who: 'lea', date: t, min: 210, tache: ecran, projet: resa }, 'lea')
  plusTard('h3', 'temps', { who: 'moi', date: t, min: 480, projet: site })
  return out
}
