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
