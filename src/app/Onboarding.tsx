import { useState, type FormEvent, type ComponentType, type ReactNode } from 'react'
import { BookOpen, ChevronRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { SETTINGS_ID } from '../model'
import type { Preferences } from './preferences'
import { useSettings, useStudio } from './StudioContext'

export function Onboarding({
  Dialog,
}: {
  Dialog: ComponentType<{ open: boolean; onClose: () => void; label: string; children: ReactNode }>
}) {
  const { save } = useStudio()
  const preferences = useSettings()
  const [page, setPage] = useState(0)
  const [values, setValues] = useState({ ...preferences })
  const [issue, setIssue] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()

  function update<Key extends keyof Preferences>(key: Key, value: Preferences[Key]) {
    setValues((current) => ({ ...current, [key]: value }))
  }

  async function finish(path?: string) {
    if (pending) return
    setPending(true)
    try {
      await save({ id: SETTINGS_ID, kind: 'settings', title: 'Paramètres', fields: values })
      if (path) navigate(path)
    } catch {
      setIssue('L’enregistrement a échoué. Vérifiez le stockage du navigateur.')
    } finally {
      setPending(false)
    }
  }

  function next(event: FormEvent) {
    event.preventDefault()
    setPage((step) => step + 1)
  }

  return (
    <Dialog open onClose={() => void finish()} label="Bienvenue dans Bac Studio">
      <div className="onboarding">
        {page === 0 && (
          <>
            <span className="tile-icon">
              <BookOpen size={22} />
            </span>
            <p>
              Vos cours, citations et lectures linéaires prennent place dans les quatre objets d’étude.
              Vos révisions se construisent ensuite à partir de ces fiches.
            </p>
            <div className="tag-row">
              <button className="button" onClick={() => setPage(1)}>
                Configurer mon espace <ChevronRight size={17} />
              </button>
              <button className="text-button" onClick={() => void finish()}>
                Plus tard
              </button>
            </div>
          </>
        )}
        {page === 1 && (
          <form className="form-stack" onSubmit={next}>
            <label>
              Prénom ou nom affiché
              <input
                maxLength={70}
                value={values.name}
                onChange={(event) => update('name', event.target.value)}
              />
            </label>
            <label>
              Année scolaire
              <input
                required
                maxLength={25}
                value={values.year}
                onChange={(event) => update('year', event.target.value)}
              />
            </label>
            <div className="two-fields">
              <label>
                Objectif écrit
                <input
                  value={values.writtenGoal}
                  maxLength={15}
                  onChange={(event) => update('writtenGoal', event.target.value)}
                />
              </label>
              <label>
                Objectif oral
                <input
                  maxLength={15}
                  value={values.oralGoal}
                  onChange={(event) => update('oralGoal', event.target.value)}
                />
              </label>
            </div>
            <button className="button">
              Continuer <ChevronRight size={17} />
            </button>
          </form>
        )}
        {page === 2 && (
          <form className="form-stack" onSubmit={next}>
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
                {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day, index) => {
                  const value = (index + 1) % 7
                  return (
                    <label key={day}>
                      <input
                        type="checkbox"
                        checked={values.days.includes(value)}
                        onChange={(event) =>
                          update(
                            'days',
                            event.target.checked
                              ? [...values.days, value]
                              : values.days.filter((entry) => entry !== value),
                          )
                        }
                      />
                      {day}
                    </label>
                  )
                })}
              </div>
            </fieldset>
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
            </div>
            <button className="button">
              Continuer <ChevronRight size={17} />
            </button>
          </form>
        )}
        {page === 3 && (
          <>
            <p>Votre bibliothèque est prête. Ajoutez une œuvre ou importez un cours pour commencer.</p>
            <div className="tag-row">
              <button
                className="button"
                disabled={pending}
                onClick={() => void finish('/bibliotheque/nouveau?type=work')}
              >
                Ajouter une œuvre
              </button>
              <button
                className="button secondary"
                disabled={pending}
                onClick={() => void finish('/importer')}
              >
                Importer un cours
              </button>
              <button disabled={pending} className="text-button" onClick={() => void finish()}>
                Terminer
              </button>
            </div>
          </>
        )}
        {issue && (
          <p className="notice error" role="alert">
            {issue}
          </p>
        )}
      </div>
    </Dialog>
  )
}
