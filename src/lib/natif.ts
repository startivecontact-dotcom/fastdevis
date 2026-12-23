/** Lien avec l'application iPhone (dossier ios/), qui affiche ce site et gère widget, écran verrouillé et position. */

interface Pont {
  postMessage(m: { type: string; data: string | null }): Promise<unknown>
}
declare global {
  interface Window {
    webkit?: { messageHandlers?: { quai?: Pont } }
    /** trajet connu de l'application au chargement (JSON), null s'il n'y en a pas */
    __quaiSuivi?: string | null
    /** appelé par l'application quand le trajet a avancé de son côté */
    __quaiRecevoir?: (json: string | null) => void
  }
}
const pont = window.webkit?.messageHandlers?.quai
export const dansApp = !!pont
export const dire = (type: 'suivi' | 'panneaux', data: unknown) => {
  void pont?.postMessage({ type, data: data === null ? null : JSON.stringify(data) }).catch(() => {})
}
