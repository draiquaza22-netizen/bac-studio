import { useState, type FormEvent } from 'react'
import { useStudio } from '../../app/StudioContext'
import { SETTINGS_ID } from '../../model'
import { DEFAULT_WEIGHTS, DEFAULT_XP, type CoachWeights, type XpSettings } from './engine'

const weightLabels: Record<keyof CoachWeights, string> = {
  urgency: 'Échéance',
  mastery: 'Maîtrise fragile',
  errors: 'Erreurs récentes',
  exam: 'Proximité du bac',
  novelty: 'Nouveauté',
}
const xpLabels: Record<keyof XpSettings, string> = {
  first: 'Première réussite',
  spaced: 'Réussite à échéance',
  session: 'Bonus de session',
}

export function CoachPreferences({ weights, xp }: { weights: CoachWeights; xp: XpSettings }) {
  const { records, save } = useStudio()
  const [values, setValues] = useState(weights)
  const [rewards, setRewards] = useState(xp)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!Object.values(values).some(Boolean)) {
      setStatus('Renseigne au moins un poids supérieur à zéro.')
      return
    }
    const current = records.find((record) => record.id === SETTINGS_ID && !record.deletedAt)
    setSaving(true)
    setStatus('')
    try {
      await save({
        id: SETTINGS_ID,
        kind: 'settings',
        title: 'Paramètres',
        fields: { ...current?.fields, reviewWeights: values, reviewXp: rewards },
      })
      setStatus('Réglages enregistrés.')
    } catch {
      setStatus('Les réglages n’ont pas pu être enregistrés.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="review-coach-settings">
      <summary>Régler le coach et l’expérience</summary>
      <form className="review-bank-form" onSubmit={(event) => void submit(event)}>
        <h3>Poids des critères de sélection</h3>
        <p className="review-muted">
          Les poids sont ramenés à un total de 100 %. Une valeur zéro désactive un critère.
        </p>
        <div className="review-filter">
          {(Object.keys(weightLabels) as (keyof CoachWeights)[]).map((key) => (
            <label key={key}>
              {weightLabels[key]}
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                required
                value={values[key]}
                onChange={(event) => setValues({ ...values, [key]: Number(event.target.value) })}
              />
            </label>
          ))}
        </div>
        <h3>Barème en XP</h3>
        <div className="review-filter">
          {(Object.keys(xpLabels) as (keyof XpSettings)[]).map((key) => (
            <label key={key}>
              {xpLabels[key]}
              <input
                type="number"
                min={0}
                max={50}
                step={1}
                required
                value={rewards[key]}
                onChange={(event) => setRewards({ ...rewards, [key]: Number(event.target.value) })}
              />
            </label>
          ))}
        </div>
        <div className="review-actions">
          <button type="submit" className="button secondary" disabled={saving}>
            Enregistrer les réglages
          </button>
          <button
            type="button"
            className="button ghost"
            onClick={() => {
              setValues(DEFAULT_WEIGHTS)
              setRewards(DEFAULT_XP)
              setStatus('')
            }}
          >
            Valeurs initiales
          </button>
        </div>
        {status && (
          <p className="review-notice" role="status">
            {status}
          </p>
        )}
      </form>
    </details>
  )
}
