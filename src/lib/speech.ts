import { useCallback, useEffect, useRef, useState } from 'react'

/* Minimal typings for the Web Speech API (not in lib.dom for every TS version). */
interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: { transcript: string }
}
interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type Ctor = new () => SpeechRecognitionLike

function getCtor(): Ctor | null {
  const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const speechSupported = () => getCtor() !== null

const ERRORS: Record<string, string> = {
  'not-allowed': "Accès au micro refusé. Autorisez le micro dans les réglages du navigateur.",
  'service-not-allowed': "La dictée n'est pas autorisée sur ce navigateur.",
  'audio-capture': 'Aucun micro détecté.',
  network: 'La reconnaissance vocale nécessite une connexion internet.',
}

/**
 * Continuous French dictation. `finalText` accumulates confirmed words,
 * `interim` holds the words currently being recognized.
 */
export function useDictation(onFinal?: (chunk: string) => void) {
  const [listening, setListening] = useState(false)
  const [interim, setInterim] = useState('')
  const [error, setError] = useState<string | null>(null)
  const recRef = useRef<SpeechRecognitionLike | null>(null)
  const wantRef = useRef(false)
  const onFinalRef = useRef(onFinal)
  useEffect(() => {
    onFinalRef.current = onFinal
  })

  const stop = useCallback(() => {
    wantRef.current = false
    recRef.current?.stop()
    setListening(false)
    setInterim('')
  }, [])

  const start = useCallback(() => {
    const C = getCtor()
    if (!C) {
      setError("La dictée vocale n'est pas disponible sur ce navigateur. Utilisez Chrome, Edge ou Safari, ou la dictée du clavier de votre téléphone.")
      return
    }
    setError(null)
    const rec = new C()
    rec.lang = 'fr-FR'
    rec.continuous = true
    rec.interimResults = true
    rec.onresult = (e) => {
      let live = ''
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]
        if (r.isFinal) onFinalRef.current?.(r[0].transcript.trim())
        else live += r[0].transcript
      }
      setInterim(live)
    }
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return
      setError(ERRORS[e.error] ?? `Erreur de reconnaissance vocale (${e.error}).`)
      wantRef.current = false
    }
    rec.onend = () => {
      // browsers stop after silence: restart while the user still wants to dictate
      if (wantRef.current) {
        try {
          rec.start()
          return
        } catch {
          /* fallthrough */
        }
      }
      setListening(false)
      setInterim('')
    }
    recRef.current = rec
    wantRef.current = true
    try {
      rec.start()
      setListening(true)
    } catch {
      setError('Impossible de démarrer le micro.')
    }
  }, [])

  useEffect(() => () => {
    wantRef.current = false
    recRef.current?.abort()
  }, [])

  return { listening, interim, error, start, stop, supported: speechSupported() }
}
