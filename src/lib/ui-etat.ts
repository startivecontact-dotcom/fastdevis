import { useSyncExternalStore } from 'react'

/** Adresse : `#/projet/x/taches~t~id` ouvre la tâche par-dessus la page en cours. */
const lireHash = () => {
  const [page, ...rest] = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('~')
  const [route = '', ...args] = page.split('/')
  return { route, args, page, tache: rest[0] === 't' ? rest[1] : null }
}
export type Adresse = ReturnType<typeof lireHash>
let adresse = lireHash()
const L = new Set<() => void>()
window.addEventListener('hashchange', () => {
  adresse = lireHash()
  for (const f of L) f()
})
const sub = (f: () => void) => (L.add(f), () => void L.delete(f))
export const useAdresse = () => useSyncExternalStore(sub, () => adresse)
export const va = (p: string) => void (location.hash = `#/${p}`)
export const remplace = (p: string) => location.replace(`#/${p}`)

let empile = false
export function ouvreTache(id: string) {
  const deja = !!adresse.tache
  if (deja) return remplace(`${adresse.page}~t~${id}`)
  empile = true
  va(`${adresse.page}~t~${id}`)
}
export function fermeTache() {
  if (!adresse.tache) return
  if (empile) history.back()
  else remplace(adresse.page)
  empile = false
}
/** Suit un lien interne ; une tâche s'ouvre par-dessus la page en cours. */
export const suis = (lien: string) => (lien.startsWith('tache/') ? ouvreTache(lien.slice(6)) : va(lien))

export interface Toast {
  id: number
  texte: string
  action?: { nom: string; fait: () => void }
  ton?: 'erreur'
}
let toasts: Toast[] = []
const T = new Set<() => void>()
const subT = (f: () => void) => (T.add(f), () => void T.delete(f))
export const useToasts = () => useSyncExternalStore(subT, () => toasts)
export const fermeToast = (id: number) => {
  toasts = toasts.filter((t) => t.id !== id)
  for (const f of T) f()
}
let n = 0
export function dis(texte: string, o: Omit<Toast, 'id' | 'texte'> = {}) {
  const id = ++n
  toasts = [...toasts.slice(-1), { id, texte, ...o }]
  for (const f of T) f()
  window.setTimeout(fermeToast, o.action ? 7000 : o.ton ? 6000 : 3000, id)
}
export async function copie(texte: string, fait = 'Copié') {
  try {
    await navigator.clipboard.writeText(texte)
    dis(fait)
  } catch {
    dis('La copie a été bloquée par le navigateur.', { ton: 'erreur' })
  }
}
export function telecharge(nom: string, contenu: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([contenu], { type }))
  a.download = nom
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
