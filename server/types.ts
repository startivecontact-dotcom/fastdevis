/** Format des passages, partagé entre le serveur et l'application. */

export interface Departure {
  /** identifiant de ligne, ex. C01742 */
  line: string
  dest: string
  /** instant de passage prévu (epoch ms) */
  at: number
  /** retard en minutes, absent si inconnu ou négligeable */
  late?: number
  platform?: string
  /** nom de mission RER / Transilien, ex. TEDI */
  mission?: string
  atStop?: true
  cancelled?: true
}
export interface Board {
  stop: string
  updatedAt: number
  departures: Departure[]
}

export interface Info {
  title: string
  text: string
  /** 2 : interruption, 1 : perturbation, 0 : simple information */
  level: number
  /** arrêts concernés ; absent si toute la ligne l'est */
  stops?: string[]
}
/** Infos trafic en cours, par identifiant de ligne. */
export type Infos = Record<string, Info[]>

export interface LineBadge {
  id: string
  label: string
  mode: 'metro' | 'rer' | 'train' | 'tram' | 'navette' | 'cable' | 'ter' | 'bus'
  color: string
  text: string
}
export interface Leg {
  from: string
  to: string
  start: number
  end: number
  /** distance à pied, en mètres */
  meters?: number
  /** point d'arrivée de l'étape : [latitude, longitude] */
  pos?: [number, number]
  /** absent : trajet à pied */
  ride?: {
    line: LineBadge
    dest: string
    mission?: string
    /** zone de correspondance de l'arrêt de départ, pour ouvrir ses prochains passages */
    stop?: string
    /** arrêts desservis, départ et arrivée compris */
    stops: { name: string; at: number; pos?: [number, number] }[]
    late?: number
    /** où monter pour être bien placé à la descente */
    board?: ('front' | 'middle' | 'back')[]
  }
}
export interface Trip {
  start: number
  end: number
  legs: Leg[]
  /** centimes */
  price?: number
}
/** Adresse ou lieu trouvé par la recherche. */
export interface FoundPlace {
  id: string
  name: string
  town: string
}
