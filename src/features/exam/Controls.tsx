import { useEffect, useRef, useState } from 'react'
import { Clock3, Mic, Pause, Play, Square, Volume2, VolumeX } from 'lucide-react'
import { formatClock, remainingSeconds } from './model'

export function useSecondsLeft(deadline: string | undefined) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!deadline) return
    const refresh = () => setNow(Date.now())
    const interval = window.setInterval(refresh, 250)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [deadline])
  return deadline === undefined ? undefined : remainingSeconds(deadline, now)
}

export function ExamClock({ seconds }: { seconds: number }) {
  return (
    <span
      className={`exam-clock${seconds < 60 ? ' exam-clock-ending' : ''}`}
      aria-label={`Temps restant ${formatClock(seconds)}`}
    >
      <Clock3 size={17} aria-hidden="true" />
      {formatClock(seconds)}
    </span>
  )
}

export function ReadAloud({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false)
  const [error, setError] = useState('')
  const supported =
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  useEffect(
    () => () => {
      if (supported) window.speechSynthesis.cancel()
    },
    [supported, text],
  )
  if (!supported || !text.trim()) return null

  function speak() {
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'fr-FR'
    const voice = window.speechSynthesis
      .getVoices()
      .find((candidate) => candidate.localService && candidate.lang.startsWith('fr'))
    if (!voice) {
      setError('Aucune voix française locale trouvée. Tu peux lire la question affichée.')
      return
    }
    utterance.voice = voice
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    setError('')
    setSpeaking(true)
    window.speechSynthesis.speak(utterance)
  }

  return (
    <div>
      <button type="button" className="button ghost exam-small" onClick={speak}>
        {speaking ? <VolumeX size={15} /> : <Volume2 size={15} />}
        {speaking ? 'Arrêter la lecture' : 'Écouter la question'}
      </button>
      {error && (
        <p role="status" className="exam-muted">
          {error}
        </p>
      )}
    </div>
  )
}

export interface LocalRecording {
  id: string
  duration: number
  createdAt: string
}

export function RecordOral({
  onSave,
  canPause,
}: {
  onSave: (audio: Blob, recording: LocalRecording) => Promise<void>
  canPause: boolean
}) {
  const recorder = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const mounted = useRef(true)
  const pendingRecording = useRef<{ audio: Blob; metadata: LocalRecording } | null>(null)
  const [state, setState] = useState<'idle' | 'pending' | 'recording' | 'paused' | 'saving' | 'failed'>(
    'idle',
  )
  const [info, setInfo] = useState('')
  const activeMilliseconds = useRef(0)
  const lastStarted = useRef(0)
  const startedAt = useRef('')
  const supported = typeof MediaRecorder !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (recorder.current && recorder.current.state !== 'inactive') {
        if (recorder.current.state === 'recording')
          activeMilliseconds.current += performance.now() - lastStarted.current
        recorder.current.stop()
      }
      streamRef.current?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  async function savePending() {
    const pending = pendingRecording.current
    if (!pending) return
    if (mounted.current) setState('saving')
    try {
      await onSave(pending.audio, pending.metadata)
      pendingRecording.current = null
      if (mounted.current) {
        setInfo('Enregistrement sauvegardé sur cet appareil.')
        setState('idle')
      }
    } catch {
      if (mounted.current) {
        setInfo(
          'Impossible de sauvegarder l’audio. Vérifie l’espace libre, puis réessaie sans quitter cette page.',
        )
        setState('failed')
      }
    }
  }

  async function start() {
    setState('pending')
    setInfo('')
    let stream: MediaStream | undefined
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      const mediaRecorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      const id = crypto.randomUUID()
      streamRef.current = stream
      recorder.current = mediaRecorder
      activeMilliseconds.current = 0
      lastStarted.current = performance.now()
      startedAt.current = new Date().toISOString()
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data)
      }
      mediaRecorder.onstop = () => {
        stream?.getTracks().forEach((track) => track.stop())
        if (!chunks.length) {
          if (mounted.current) {
            setInfo('Le navigateur n’a reçu aucun son.')
            setState('idle')
          }
          return
        }
        pendingRecording.current = {
          audio: new Blob(chunks, { type: mediaRecorder.mimeType || chunks[0]?.type }),
          metadata: {
            id,
            duration: Math.max(1, Math.round(activeMilliseconds.current / 1000)),
            createdAt: startedAt.current,
          },
        }
        void savePending()
      }
      mediaRecorder.start(1000)
      setState('recording')
    } catch (error) {
      stream?.getTracks().forEach((track) => track.stop())
      if (!mounted.current) return
      setState('idle')
      setInfo(
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Le microphone n’a pas été autorisé. Tu peux poursuivre sans enregistrement.'
          : 'Le microphone est indisponible sur cet appareil.',
      )
    }
  }

  function pauseOrResume() {
    const current = recorder.current
    if (!current) return
    if (current.state === 'paused') {
      lastStarted.current = performance.now()
      current.resume()
      setState('recording')
    } else {
      activeMilliseconds.current += performance.now() - lastStarted.current
      current.pause()
      setState('paused')
    }
  }

  function stop() {
    const current = recorder.current
    if (!current || current.state === 'inactive') return
    if (current.state === 'recording')
      activeMilliseconds.current += performance.now() - lastStarted.current
    setState('saving')
    current.stop()
  }

  if (!supported)
    return (
      <p className="exam-muted">
        L’enregistrement audio nécessite un navigateur compatible et une connexion sécurisée.
      </p>
    )

  return (
    <div className="exam-recorder">
      <p className="exam-muted">
        Le son reste sur cet appareil. Le navigateur demande ton accord au démarrage.
      </p>
      <div className="exam-actions">
        {state === 'idle' && (
          <button type="button" className="button secondary" onClick={() => void start()}>
            <Mic size={16} /> Autoriser le micro et enregistrer
          </button>
        )}
        {state === 'pending' && <p role="status">En attente d’autorisation…</p>}
        {state === 'saving' && <p role="status">Sauvegarde de l’enregistrement…</p>}
        {state === 'failed' && (
          <button type="button" className="button secondary" onClick={() => void savePending()}>
            Réessayer la sauvegarde
          </button>
        )}
        {(state === 'recording' || state === 'paused') && (
          <>
            <button type="button" className="button secondary" onClick={stop}>
              <Square size={15} /> Arrêter et sauvegarder
            </button>
            {canPause && (
              <button type="button" className="button ghost" onClick={pauseOrResume}>
                {state === 'recording' ? <Pause size={15} /> : <Play size={15} />}
                {state === 'recording' ? 'Mettre en pause' : 'Reprendre'}
              </button>
            )}
            <span className="exam-recording-state" role="status">
              {state === 'recording' ? 'Enregistrement en cours' : 'En pause'}
            </span>
          </>
        )}
      </div>
      {info && (
        <p role="status" className="exam-muted">
          {info}
        </p>
      )}
    </div>
  )
}

export function AudioPlayer({ load }: { load: () => Promise<Blob | undefined> }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState(false)
  useEffect(() => {
    let disposed = false
    let objectUrl: string | undefined
    void load()
      .then((blob) => {
        if (disposed) return
        if (!blob) {
          setError(true)
          return
        }
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {
        if (!disposed) setError(true)
      })
    return () => {
      disposed = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [load])
  if (error) return <p className="exam-muted">Enregistrement indisponible sur cet appareil.</p>
  if (!url) return <p className="exam-muted">Chargement de l’enregistrement…</p>
  return <audio controls src={url} preload="metadata" aria-label="Réécouter la prestation" />
}
