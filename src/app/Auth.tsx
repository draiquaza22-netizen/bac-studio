import { useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, CloudOff, Mail } from 'lucide-react'
import { Link } from 'react-router-dom'
import { supabase } from '../data/supabase'

type AuthMode = 'login' | 'register' | 'reset' | 'recovery'

export function AuthPage({ recovery, complete }: { recovery: boolean; complete: () => void }) {
  const [mode, setMode] = useState<AuthMode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const current = recovery ? 'recovery' : mode
  const heading = {
    login: 'Content de vous revoir',
    register: 'Créez votre espace',
    reset: 'Mot de passe oublié',
    recovery: 'Choisir un nouveau mot de passe',
  }[current]
  const labels = {
    login: 'Se connecter',
    register: 'Créer mon compte',
    reset: 'Envoyer le lien',
    recovery: 'Enregistrer le mot de passe',
  }

  function changeMode(next: AuthMode) {
    setMode(next)
    setMessage('')
    setError('')
    setPassword('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!supabase || loading) return
    setLoading(true)
    setMessage('')
    setError('')
    const redirectTo = new URL('/connexion', window.location.origin).href
    try {
      if (current === 'reset') {
        const { error: issue } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
        if (issue) throw issue
        setMessage('Si cette adresse est associée à un compte, un lien lui sera envoyé.')
      } else if (current === 'register') {
        const { data, error: issue } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo },
        })
        if (issue) throw issue
        if (data.session) complete()
        else setMessage('Vérifiez votre boîte de réception pour confirmer votre inscription.')
      } else if (current === 'recovery') {
        const { error: issue } = await supabase.auth.updateUser({ password })
        if (issue) throw issue
        complete()
      } else {
        const { error: issue } = await supabase.auth.signInWithPassword({ email, password })
        if (issue) throw issue
        complete()
      }
    } catch (issue) {
      const code = typeof issue === 'object' && issue && 'code' in issue ? issue.code : null
      const translated =
        code === 'invalid_credentials'
          ? 'Adresse ou mot de passe incorrect.'
          : code === 'email_not_confirmed'
            ? 'Confirmez votre adresse avec le lien reçu par e-mail.'
            : code === 'over_email_send_rate_limit'
              ? 'Trop de demandes. Réessayez dans quelques minutes.'
              : code === 'weak_password'
                ? 'Choisissez un mot de passe plus long et différent.'
                : 'La demande a échoué. Vérifiez la connexion et réessayez.'
      setError(translated)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="auth-page">
      <Link to="/" className="brand auth-brand">
        <span className="brand-mark">
          <BookOpen size={22} />
        </span>
        <span>Bac Studio</span>
      </Link>
      <section className="panel auth-card">
        <span className="tile-icon">
          <Mail size={21} />
        </span>
        <h1>{heading}</h1>
        {supabase ? (
          <>
            <p className="muted">
              {current === 'reset'
                ? 'Saisissez votre adresse pour demander un lien de réinitialisation.'
                : 'Retrouvez votre espace personnel sur vos appareils.'}
            </p>
            <form className="form-stack" onSubmit={submit}>
              {current !== 'recovery' && (
                <label>
                  Adresse e-mail
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
              )}
              {current !== 'reset' && (
                <label>
                  Mot de passe
                  <input
                    name="password"
                    type="password"
                    autoComplete={current === 'login' ? 'current-password' : 'new-password'}
                    minLength={current === 'login' ? undefined : 8}
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
              )}
              {error && (
                <p className="notice error" role="alert">
                  {error}
                </p>
              )}
              {message && (
                <p className="notice" role="status">
                  {message}
                </p>
              )}
              <button className="button" disabled={loading}>
                {loading ? 'Demande en cours…' : labels[current]} <ArrowRight size={17} />
              </button>
            </form>
            {!recovery && (
              <div className="auth-switch">
                {mode === 'login' ? (
                  <>
                    <button className="text-button" onClick={() => changeMode('register')}>
                      Créer un compte
                    </button>
                    <button className="text-button" onClick={() => changeMode('reset')}>
                      Mot de passe oublié ?
                    </button>
                  </>
                ) : (
                  <button className="text-button" onClick={() => changeMode('login')}>
                    Retour à la connexion
                  </button>
                )}
              </div>
            )}
          </>
        ) : (
          <p className="notice">
            <CloudOff size={18} /> Les comptes sont indisponibles avec ce déploiement. L’espace local est
            accessible sur cet appareil.
          </p>
        )}
        <Link to="/" className="text-button auth-back">
          <ArrowLeft size={17} /> Retour à l’espace de travail
        </Link>
      </section>
    </main>
  )
}
