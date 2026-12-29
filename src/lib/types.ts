export type Kind = 'projet' | 'tache' | 'etape' | 'message' | 'point' | 'lu' | 'membre' | 'client' | 'idee' | 'objectif' | 'temps'
export type Status = 'a-faire' | 'en-cours' | 'a-valider' | 'fait'
export type Stage = 'idee' | 'construction' | 'test' | 'en-ligne' | 'pause'
export type EtatClient = 'contact' | 'devis' | 'signe' | 'paye' | 'perdu'
export type Repeat = 'jour' | 'semaine' | 'mois'

export interface Fichier {
  id: string
  nom: string
  type: string
  /** Durée d'un message vocal, en secondes. */
  duree?: number
}
export interface Lien {
  nom: string
  url: string
}
export interface Data {
  projet: { name: string; color: number; pitch?: string; stage: Stage; due?: string | null; archived?: boolean; debut?: string | null; partage?: string | null; mot?: string; notes?: string; links?: Lien[]; [chiffre: `k/${string}`]: number | null }
  tache: {
    title: string
    note?: string
    status: Status
    prio: number
    who: string[]
    due?: string | null
    tags?: string[]
    pos: number
    projet?: string | null
    point?: string | null
    repeat?: Repeat | null
    block?: string | null
    doneAt?: number | null
    doneBy?: string | null
    /** Visible sur la page du client, avec un lien à lui montrer, et la date de son accord. */
    client?: boolean
    apercu?: string
    accord?: number | null
  }
  /** Sous-tâche, sujet d'un point ou décision, rattaché à `de`. */
  etape: { de: string; type?: 'decision'; title: string; done?: boolean; pos: number }
  message: {
    text: string
    projet?: string | null
    tache_de?: string | null
    fichiers?: Fichier[]
    rep?: string | null
    pin?: boolean
    tache?: string | null
    point?: string | null
    edited?: boolean
    [reaction: `r/${string}`]: boolean
  }
  point: { title: string; date: string; duree: number; projet?: string | null; lien?: string; notes?: string; done?: number | null; repeat?: Repeat | null }
  lu: Record<string, number>
  membre: { name: string; color: number; role: 'chef' | 'membre'; notif?: 'tout' | 'moi' | 'rien'; out?: boolean }
  client: { name: string; contact?: string; tel?: string; email?: string; etat: EtatClient; montant?: number | null; recu?: number | null; mensuel?: number | null; relance?: string | null; who?: string[]; projet?: string | null; note?: string; pos: number }
  idee: { title: string; note?: string; projet?: string | null; etat: 'ouverte' | 'retenue' | 'ecartee'; suite?: string | null; [vote: `v/${string}`]: boolean }
  /** Objectif d'un mois. `source` le calcule tout seul à partir des chiffres des projets. */
  objectif: { title: string; mois: string; cible: number; fait: number; source?: 'ca' | 'clients' | null }
  /** Temps passé. `debut` est posé tant que le chronomètre tourne. */
  temps: { who: string; date: string; min: number; tache?: string | null; projet?: string | null; debut?: number | null }
}
export interface Item<K extends Kind = Kind> {
  id: string
  kind: K
  data: Data[K]
  del: boolean
  by: string
  at: number
}
export type Projet = Item<'projet'>
export type Tache = Item<'tache'>
export type Etape = Item<'etape'>
export type Message = Item<'message'>
export type Point = Item<'point'>
export type Client = Item<'client'>
export type Idee = Item<'idee'>
export type Objectif = Item<'objectif'>
export type Temps = Item<'temps'>
export type Membre = Item<'membre'>

export interface Op {
  id: string
  kind: Kind
  set?: Record<string, unknown>
  del?: boolean
}

export const STATUTS: { id: Status; nom: string }[] = [
  { id: 'a-faire', nom: 'À faire' },
  { id: 'en-cours', nom: 'En cours' },
  { id: 'a-valider', nom: 'À valider' },
  { id: 'fait', nom: 'Terminé' },
]
export const ETAPES: { id: Stage; nom: string }[] = [
  { id: 'idee', nom: 'Idée' },
  { id: 'construction', nom: 'En construction' },
  { id: 'test', nom: 'En test' },
  { id: 'en-ligne', nom: 'En ligne' },
  { id: 'pause', nom: 'En pause' },
]
export const CLIENTS: { id: EtatClient; nom: string }[] = [
  { id: 'contact', nom: 'En discussion' },
  { id: 'devis', nom: 'Devis envoyé' },
  { id: 'signe', nom: 'Signé' },
  { id: 'paye', nom: 'Payé' },
  { id: 'perdu', nom: 'Sans suite' },
]
export const PRIORITES = ['Normale', 'Haute', 'Urgente']
export const REPETE: { id: Repeat | ''; nom: string }[] = [
  { id: '', nom: 'Une seule fois' },
  { id: 'jour', nom: 'Chaque jour' },
  { id: 'semaine', nom: 'Chaque semaine' },
  { id: 'mois', nom: 'Chaque mois' },
]
