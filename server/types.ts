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
