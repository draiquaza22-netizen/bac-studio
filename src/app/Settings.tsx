import { useEffect, useState, type FormEvent } from 'react'
import {
  Archive,
  CalendarDays,
  Cloud,
  HardDrive,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Shield,
  Sun,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { forgetRememberedOwner } from '../data/offline-identity'
import { repository } from '../data/repository'
import { deleteAccount, supabase } from '../data/supabase'
import { listConflicts, resolveConflict } from '../data/sync'
import { SETTINGS_ID } from '../model'
import type { Preferences } from './preferences'
import { type Account, Dialog } from './Layout'
import { useSettings, useStudio } from './StudioContext'
import { applyTheme } from './theme'

const days = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']
const weightLabels = {
  urgency: 'Échéance de répétition espacée',
  mastery: 'Maîtrise fragile',
  errors: 'Erreurs récentes',
  exam: 'Proximité de l’épreuve',
  novelty: 'Cours récemment ajouté',
} as const
const weightKeys = Object.keys(weightLabels) as (keyof typeof weightLabels)[]
const themes = [
  { id: 'auto', title: 'Automatique', Icon: Monitor },
  { id: 'light', title: 'Clair', Icon: Sun },
  { id: 'dark', title: 'Sombre', Icon: Moon },
] as const
const examNumbers = [
  { key: 'writtenMinutes', label: 'Durée de l’écrit (min)', max: 360 },
  { key: 'preparationMinutes', label: 'Préparation orale (min)', max: 90 },
  { key: 'oralMinutes', label: 'Durée de l’oral (min)', min: 2, max: 90 },
  { key: 'firstOralMinutes', label: 'Première partie (min)', max: 89 },
  { key: 'writtenCoefficient', label: 'Coefficient écrit', max: 30 },
  { key: 'oralCoefficient', label: 'Coefficient oral', max: 30 },
  { key: 'minimumTexts', label: 'Nombre de textes à préparer', max: 80 },
] as const

export function SettingsPage({ account }: { account: Account | null }) {
  const { save, owner, records } = useStudio()
  const preferences = useSettings()
  const [draft, setDraft] = useState<Partial<Preferences>>({})
  const values = { ...preferences, ...draft }
  const [notice, setNotice] = useState('')
  const [issue, setIssue] = useState('')
  const [pending, setPending] = useState(false)
  const [pendingTheme, setPendingTheme] = useState<Preferences['theme'] | null>(null)
  const [themeIssue, setThemeIssue] = useState('')
  const [showDelete, setShowDelete] = useState(false)
  const [password, setPassword] = useState('')
  const [conflicts, setConflicts] = useState<Awaited<ReturnType<typeof listConflicts>>>([])
  const location = useLocation()

  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [location.hash])

  useEffect(() => {
    if (!account) return
    let current = true
    void listConflicts(owner).then(
      (items) => {
        if (current) setConflicts(items)
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [account, owner, records])

  function update<Key extends keyof Preferences>(key: Key, value: Preferences[Key]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setNotice('')
    setIssue('')
  }

  function saveSettings(fields: Partial<Preferences>) {
    return save(
      { id: SETTINGS_ID, kind: 'settings', title: 'Paramètres', fields },
      { mergeFields: true },
    )
  }

  async function changeTheme(theme: Preferences['theme']) {
    if (theme === preferences.theme || pendingTheme || pending) return
    setPendingTheme(theme)
    setThemeIssue('')
    applyTheme(theme)
    try {
      await saveSettings({ theme })
    } catch {
      applyTheme(preferences.theme)
      setThemeIssue('Le thème n’a pas pu être enregistré. Réessayez.')
    } finally {
      setPendingTheme(null)
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (pending || pendingTheme) return
    if (values.firstOralMinutes >= values.oralMinutes) {
      setIssue('La première partie doit durer moins longtemps que l’oral complet.')
      return
    }
    if (Object.values(values.reviewWeights).every((weight) => weight === 0)) {
      setIssue('Renseignez au moins un poids supérieur à zéro pour le coach.')
      return
    }
    setPending(true)
    try {
      await saveSettings(draft)
      setDraft({})
      setNotice('Préférences enregistrées.')
      setIssue('')
    } catch {
      setIssue('Les préférences n’ont pas pu être enregistrées.')
    } finally {
      setPending(false)
    }
  }

  async function logout() {
    if (!supabase) return
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) setIssue('La déconnexion a échoué. Réessayez en ligne.')
  }

  async function confirmDeletion(event: FormEvent) {
    event.preventDefault()
    setPending(true)
    try {
      await deleteAccount(password)
      forgetRememberedOwner()
      void supabase?.auth.signOut({ scope: 'local' })
      try {
        await repository(owner).wipe()
      } catch {
        setIssue(
          'Le compte distant a été supprimé. Effacez les données de ce site dans les paramètres du navigateur pour retirer la copie locale.',
        )
      }
      setShowDelete(false)
      setPassword('')
    } catch {
      setIssue(
        'La suppression du compte a échoué. Vérifiez le mot de passe et la disponibilité du service.',
      )
      setShowDelete(false)
      setPassword('')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <header className="page-heading">
        <h1>Paramètres</h1>
        <p className="muted">Personnalisez votre espace et gérez vos données.</p>
      </header>
      <div className="settings-layout">
        <form className="settings-form" onSubmit={submit}>
          <section className="panel settings-card">
            <h2>Mon profil</h2>
            <div className="two-fields">
              <label>
                Prénom ou nom affiché
                <input
                  value={values.name}
                  maxLength={70}
                  onChange={(event) => update('name', event.target.value)}
                  placeholder="Facultatif"
                />
              </label>
              <label>
                Année scolaire
                <input
                  value={values.year}
                  required
                  maxLength={25}
                  onChange={(event) => update('year', event.target.value)}
                />
              </label>
            </div>
          </section>
          <section className="panel settings-card">
            <h2>Apparence</h2>
            <div className="theme-grid">
              {themes.map(({ id, title, Icon }) => (
                <button
                  type="button"
                  className="theme-option"
                  key={id}
                  aria-pressed={(pendingTheme ?? preferences.theme) === id}
                  disabled={pending || pendingTheme !== null}
                  onClick={() => void changeTheme(id)}
                >
                  <Icon size={20} />
                  {title}
                </button>
              ))}
            </div>
            {themeIssue && (
              <p className="notice error" role="alert">
                {themeIssue}
              </p>
            )}
            <label className="inline-label">
              <input
                type="checkbox"
                checked={values.largeText}
                onChange={(event) => update('largeText', event.target.checked)}
              />{' '}
              Agrandir les textes
            </label>
          </section>
          <section className="panel settings-card" id="epreuves">
            <h2>Épreuves et objectifs</h2>
            <p className="muted">
              La date proposée pour l’écrit correspond au calendrier métropolitain de juin 2027.
            </p>
            <div className="two-fields">
              <label>
                Date de l’écrit
                <input
                  type="date"
                  value={values.writtenDate}
                  onChange={(event) => update('writtenDate', event.target.value)}
                />
              </label>
              <label>
                Date de l’oral
                <input
                  type="date"
                  value={values.oralDate}
                  onChange={(event) => update('oralDate', event.target.value)}
                />
              </label>
              <label>
                Objectif écrit sur 20
                <input
                  value={values.writtenGoal}
                  maxLength={15}
                  onChange={(event) => update('writtenGoal', event.target.value)}
                />
              </label>
              <label>
                Objectif oral sur 20
                <input
                  value={values.oralGoal}
                  maxLength={15}
                  onChange={(event) => update('oralGoal', event.target.value)}
                />
              </label>
            </div>
            <details>
              <summary>Durées, coefficients et textes au programme</summary>
              <div className="two-fields settings-numbers">
                {examNumbers.map(({ key, label, max }) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      min={key === 'oralMinutes' ? 2 : 1}
                      max={max}
                      required
                      value={values[key] || ''}
                      onChange={(event) => update(key, Number(event.target.value))}
                    />
                  </label>
                ))}
              </div>
            </details>
          </section>
          <section className="panel settings-card">
            <h2>Mes habitudes de révision</h2>
            <label>
              Durée habituelle
              <select
                value={values.minutes}
                onChange={(event) => update('minutes', Number(event.target.value))}
              >
                {[10, 15, 20].map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="days-set">
              <legend>Jours disponibles</legend>
              <div className="days-grid">
                {[1, 2, 3, 4, 5, 6, 0].map((index) => (
                  <label key={index}>
                    <input
                      type="checkbox"
                      checked={values.days.includes(index)}
                      onChange={(event) =>
                        update(
                          'days',
                          event.target.checked
                            ? [...values.days, index]
                            : values.days.filter((day) => day !== index),
                        )
                      }
                    />
                    {days[index]}
                  </label>
                ))}
              </div>
            </fieldset>
            <details>
              <summary>Pondération des priorités de révision</summary>
              <div className="two-fields settings-numbers">
                {weightKeys.map((key) => (
                  <label key={key}>
                    {weightLabels[key]}
                    <input
                      type="number"
                      min={0}
                      max={100}
                      required
                      value={values.reviewWeights[key]}
                      onChange={(event) =>
                        update('reviewWeights', {
                          ...values.reviewWeights,
                          [key]: Number(event.target.value),
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            </details>
          </section>
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
          {issue && (
            <p className="notice error" role="alert">
              {issue}
            </p>
          )}
          <button className="button" disabled={pending || pendingTheme !== null}>
            Enregistrer les préférences
          </button>
        </form>
        <aside className="settings-side">
          <section className="panel settings-card">
            <div className="widget-heading">
              <span className="tile-icon">
                <Cloud size={19} />
              </span>
              <h2>Compte</h2>
            </div>
            {account ? (
              <>
                <p className="muted">{account.email}</p>
                <button className="button secondary" onClick={() => void logout()}>
                  <LogOut size={17} /> Se déconnecter
                </button>
                {import.meta.env.VITE_SUPABASE_ACCOUNT_DELETION === 'true' && (
                  <button className="text-button delete-account" onClick={() => setShowDelete(true)}>
                    Supprimer mon compte
                  </button>
                )}
              </>
            ) : (
              <>
                <p className="muted">
                  {supabase
                    ? 'Connectez-vous pour synchroniser vos fiches entre appareils. Vous pouvez transférer un espace local avec une sauvegarde.'
                    : 'Vous travaillez sur cet appareil. La synchronisation nécessite un projet Supabase configuré.'}
                </p>
                {supabase && (
                  <Link className="button secondary" to="/connexion">
                    <LogIn size={17} /> Se connecter
                  </Link>
                )}
              </>
            )}
          </section>
          <section className="panel settings-card">
            <div className="widget-heading">
              <span className="tile-icon">
                <HardDrive size={19} />
              </span>
              <h2>Mes données</h2>
            </div>
            <Link className="collection-row" to="/sauvegardes">
              <Archive size={18} />
              <span>Sauvegardes et corbeille</span>
            </Link>
            <Link className="collection-row" to="/calendrier">
              <CalendarDays size={18} />
              <span>Calendrier</span>
            </Link>
          </section>
          <section className="panel settings-card">
            <div className="widget-heading">
              <span className="tile-icon">
                <Shield size={19} />
              </span>
              <h2>Confidentialité</h2>
            </div>
            <p className="muted">
              L’extraction PDF s’effectue sur cet appareil. Les enregistrements oraux restent dans son
              navigateur. L’IA externe est désactivée.
            </p>
          </section>
          {conflicts.length > 0 && (
            <section className="panel settings-card">
              <h2>Conflits de synchronisation</h2>
              {conflicts.map((item) => (
                <Conflict
                  key={item.id}
                  conflict={item}
                  owner={owner}
                  onResolved={() => void listConflicts(owner).then(setConflicts)}
                />
              ))}
            </section>
          )}
        </aside>
      </div>
      <Dialog open={showDelete} onClose={() => setShowDelete(false)} label="Supprimer mon compte">
        <p>Cette action supprime l’espace distant. Exportez vos données avant de confirmer.</p>
        <form className="form-stack" onSubmit={confirmDeletion}>
          <label>
            Mot de passe
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button className="button danger" disabled={pending}>
            Confirmer la suppression
          </button>
        </form>
      </Dialog>
    </>
  )
}

function Conflict({
  conflict,
  owner,
  onResolved,
}: {
  conflict: Awaited<ReturnType<typeof listConflicts>>[number]
  owner: string
  onResolved: () => void
}) {
  const [error, setError] = useState(false)
  const [merge, setMerge] = useState(false)
  const [combined, setCombined] = useState(() => JSON.stringify(conflict.suggested, null, 2))
  async function choose(choice: 'local' | 'remote' | 'manual') {
    try {
      await resolveConflict(owner, conflict.id, choice === 'manual' ? JSON.parse(combined) : choice)
      onResolved()
    } catch {
      setError(true)
    }
  }
  return (
    <div className="conflict-entry">
      <strong>{conflict.local.title}</strong>
      <p className="muted">{conflict.paths.join(' · ')}</p>
      <details>
        <summary>Comparer les versions</summary>
        <h3>Version locale</h3>
        <pre>{JSON.stringify(conflict.local, null, 2)}</pre>
        <h3>Version distante</h3>
        <pre>{JSON.stringify(conflict.remote, null, 2)}</pre>
      </details>
      <div className="tag-row">
        <button type="button" className="button secondary small" onClick={() => void choose('local')}>
          Version locale
        </button>
        <button type="button" className="button secondary small" onClick={() => void choose('remote')}>
          Version distante
        </button>
        <button type="button" className="button ghost small" onClick={() => setMerge(!merge)}>
          Fusion manuelle
        </button>
      </div>
      {merge && (
        <div className="form-stack">
          <label>
            Contenu fusionné au format JSON
            <textarea rows={10} value={combined} onChange={(event) => setCombined(event.target.value)} />
          </label>
          <button type="button" className="button small" onClick={() => void choose('manual')}>
            Enregistrer la fusion
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="notice error">
          La résolution a échoué. Réessayez.
        </p>
      )}
    </div>
  )
}
