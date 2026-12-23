import type { Board, Leg, LineBadge, Trip } from '../../server/types.ts'

/** Trajet suivi, tel qu'il est gardé sur le téléphone. */
export interface Suivi {
  trip: Trip
  to: { id: string; name: string }
  /** étape en cours ; égale au nombre d'étapes à l'arrivée */
  step: number
  aboard: boolean
  /** début de l'étape en cours */
  at: number
  /** passage attendu */
  dep?: number
  /** décalage du véhicule où l'on est, par rapport au trajet prévu */
  shift?: number
  apres?: number
  manual?: number
  /** dernier nouveau calcul */
  calcul?: number
}
export interface Position {
  lat: number
  lon: number
  accuracy: number
  at: number
}
export interface Vue {
  phase: 'marche' | 'attente' | 'bord' | 'arrive'
  arrivee: number
  etapes: Leg[]
  suite: number[]
  marche?: number
  avance?: number
  parti?: boolean
  prochain?: NonNullable<Leg['ride']> & { arret: string; at: number; direct: boolean; voie?: string; retard: number; quai: boolean }
  bord?: { ligne: LineBadge; dest: string; descendre: string; at: number; reste: number; suivant: string }
  recalcul?: { de: string; quand?: string }
}
export function metres(a: [number, number], b: [number, number]): number
export function prochain(f: Suivi): number
export function arretUtile(f: Suivi, now: number): string
export function corriger(f: Suivi, geste: 'monte' | 'suite' | 'rate', now: number): Suivi
export function avancer(f: Suivi, now: number, pos?: Position | null, board?: Board | null): Suivi
export function guider(f: Suivi, now: number, pos?: Position | null, board?: Board | null): Vue
export function recaler(f: Suivi, trips: Trip[], now: number, enCours: boolean): Suivi
