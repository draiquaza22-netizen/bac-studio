import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  Clock3,
  Feather,
  Landmark,
  Layers,
  Mic,
  PenLine,
  Plus,
  Sparkles,
  Target,
  Theater,
  TrendingUp,
} from 'lucide-react'
import { OBJECTS } from '../model'
import { getReviewOverview, recommendedDays } from '../features/review/reviewData'
import { useSettings, useStudio } from './StudioContext'

const objectIcons = { theatre: Theater, poesie: Feather, roman: BookOpen, idees: Landmark }
const durationChoices = [5, 10, 15, 20]
const weekday = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' })

function formatDate(value: string) {
  const instant = new Date(`${value.slice(0, 10)}T12:00:00`)
  return Number.isNaN(instant.getTime()) ? '' : shortDate.format(instant)
}

export function remainingDays(value: string, today = new Date()) {
  const deadline = Date.parse(`${value}T00:00:00Z`)
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Number.isNaN(deadline) ? null : Math.round((deadline - start) / 86_400_000)
}

export function Dashboard() {
  const { records } = useStudio()
  const preferences = useSettings()
  const [picked, setPicked] = useState<number | null>(null)
  const minutes = picked ?? preferences.minutes
  const overview = getReviewOverview(records, minutes)
  const dates = recommendedDays(records)
  const valid = records.filter((record) => !record.deletedAt)
  const deadline = formatDate(preferences.writtenDate)
  const left = remainingDays(preferences.writtenDate)
  const sessionReady = overview.plan.length > 0
  const workingSources = [
    ...new Map(overview.plan.map((item) => [item.exercise.sourceId, item])).values(),
  ].slice(0, 3)
  const hasExercises = overview.exercises.length > 0
  const oralDays = remainingDays(preferences.oralDate)
  const name = preferences.name.trim()

  return (
    <div className="dashboard">
      <header className="dashboard-greeting">
        <div>
          <p className="today-label">
            <CalendarDays size={15} />
            {weekday.format(new Date())}
          </p>
          <h1>{name ? `Bonjour, ${name}` : 'Tableau de bord'}</h1>
          <p className="welcome-note">Votre espace de travail pour le bac de français.</p>
        </div>
        <Link to="/calendrier" className="button secondary dashboard-calendar">
          <CalendarDays size={17} /> Voir mon calendrier
        </Link>
      </header>
      <div className="dashboard-grid">
        <div className="dashboard-primary">
          <section className="session-hero" aria-labelledby="session-title">
            <div className="hero-body">
              <p className="hero-label">
                <Sparkles size={16} /> SESSION PERSONNALISÉE
              </p>
              <h2 id="session-title">
                {sessionReady
                  ? 'Prêt à réviser ?'
                  : hasExercises
                    ? 'Vos révisions sont à jour'
                    : 'Votre prochaine session'}
              </h2>
              <p>
                {sessionReady
                  ? `${overview.plan.length} exercice${overview.plan.length > 1 ? 's' : ''} sélectionné${overview.plan.length > 1 ? 's' : ''} à partir de vos fiches et de vos dernières réponses.`
                  : hasExercises
                    ? 'Les prochaines échéances sont visibles dans le calendrier.'
                    : 'Ajoutez vos premières fiches pour créer une session de révision à partir de vos cours.'}
              </p>
              <div className="hero-duration" aria-label="Durée de la session">
                <Clock3 size={16} />
                {durationChoices.map((duration) => (
                  <button
                    key={duration}
                    type="button"
                    aria-pressed={minutes === duration}
                    onClick={() => setPicked(duration)}
                  >
                    {duration} min
                  </button>
                ))}
              </div>
              <Link
                className="button hero-button"
                to={
                  sessionReady
                    ? `/revisions?minutes=${minutes}&start=1`
                    : hasExercises
                      ? '/revisions'
                      : '/bibliotheque/nouveau'
                }
              >
                {sessionReady
                  ? 'Commencer la révision'
                  : hasExercises
                    ? 'Voir mes exercices'
                    : 'Ajouter une fiche'}
                <ArrowRight size={17} />
              </Link>
            </div>
          </section>
          {workingSources.length > 0 && (
            <details className="panel session-selection">
              <summary>Dans cette session</summary>
              <ul>
                {workingSources.map(({ exercise, reasons }) => (
                  <li key={exercise.sourceId}>
                    <strong>
                      {valid.find(({ id }) => id === exercise.sourceId)?.title || exercise.question}
                    </strong>
                    {reasons.length > 0 && <span>{reasons.slice(0, 2).join(' · ')}</span>}
                  </li>
                ))}
              </ul>
            </details>
          )}

          <section className="study-section" aria-labelledby="study-title">
            <div className="section-heading">
              <div>
                <h2 id="study-title">Objets d’étude</h2>
                <p>Votre bibliothèque, organisée par programme.</p>
              </div>
              <Link className="text-button deep-link" to="/bibliotheque">
                Toute la bibliothèque <ArrowRight size={16} />
              </Link>
            </div>
            <div className="study-grid">
              {OBJECTS.map((object) => {
                const items = valid.filter((record) => record.objectId === object.id)
                const work = items.filter((record) => record.kind === 'work').length
                const readings = items.filter((record) => record.kind === 'reading').length
                const { mastery, due } = overview.objects[object.id]
                const Icon = objectIcons[object.id]
                return (
                  <Link
                    key={object.id}
                    to={`/bibliotheque?objet=${object.id}`}
                    className={`panel study-card ${object.color}`}
                  >
                    <div className="study-top">
                      <span className="object-icon">
                        <Icon size={22} strokeWidth={1.75} />
                      </span>
                      <ArrowUpRight className="study-arrow" size={18} />
                    </div>
                    <h3>{object.label}</h3>
                    <p>{object.period}</p>
                    <div className="study-meta">
                      <span>
                        {work} œuvre{work > 1 ? 's' : ''}
                      </span>
                      <span>
                        {readings} texte{readings > 1 ? 's' : ''}
                      </span>
                      {due > 0 && <span>{due} à revoir</span>}
                    </div>
                    <div className="study-progress">
                      <span className="progress-track">
                        <span style={{ width: `${mastery ?? 0}%` }} />
                      </span>
                      <small>{mastery == null ? 'Non évalué' : `${mastery} % maîtrisé`}</small>
                    </div>
                  </Link>
                )
              })}
            </div>
          </section>
        </div>
        <aside className="dashboard-aside" aria-label="Échéances et progression">
          <section className="panel exam-card">
            <div className="widget-heading">
              <span className="tile-icon">
                <CalendarDays size={19} />
              </span>
              <h2>Prochaines épreuves</h2>
              <Link
                to="/parametres#epreuves"
                className="icon-button"
                aria-label="Modifier les dates des épreuves"
              >
                <ArrowUpRight size={17} />
              </Link>
            </div>
            <div className="exam-countdown">
              {left === null ? (
                <strong>Date à définir</strong>
              ) : (
                <strong>
                  {left < 0 ? (
                    'Écrit passé'
                  ) : left === 0 ? (
                    'Aujourd’hui'
                  ) : (
                    <>
                      {left} <span>jours</span>
                    </>
                  )}
                </strong>
              )}
              <p>{deadline ? `Écrit du bac · ${deadline}` : 'Écrit du bac'}</p>
            </div>
            <div className="exam-info">
              <span>
                <PenLine size={16} /> Objectif écrit
              </span>
              <strong>{preferences.writtenGoal || '—'} / 20</strong>
            </div>
            <div className="exam-info">
              <span>
                <Mic size={16} /> Oral du bac
              </span>
              <strong>
                {formatDate(preferences.oralDate) || 'À renseigner'}
                {oralDays !== null && oralDays > 0 ? ` · J−${oralDays}` : ''}
              </strong>
            </div>
            <div className="exam-info">
              <span>
                <Target size={16} /> Objectif oral
              </span>
              <strong>{preferences.oralGoal || '—'} / 20</strong>
            </div>
          </section>
          <section className="panel progress-card">
            <div className="widget-heading">
              <span className="tile-icon warm">
                <TrendingUp size={19} />
              </span>
              <h2>Ma progression</h2>
              <Link to="/statistiques" className="icon-button" aria-label="Voir les statistiques">
                <ArrowUpRight size={17} />
              </Link>
            </div>
            <div className="level-row">
              <strong>Niveau {overview.level.level}</strong>
              <span>{overview.xp} XP</span>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="Progression du niveau"
              aria-valuenow={overview.level.progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${overview.level.progress}%` }} />
            </div>
            <p className="widget-caption">
              {overview.completed
                ? `${overview.level.remaining} XP jusqu’au prochain niveau.`
                : 'Vos révisions font progresser votre niveau.'}
            </p>
            {overview.badges.at(-1) && <p className="widget-caption">{overview.badges.at(-1)?.label}</p>}
          </section>
          <section className="panel actions-card">
            <div className="section-heading">
              <h2>Accès rapides</h2>
            </div>
            <Link to="/importer">
              <span className="tile-icon">
                <ArrowDownToLine size={17} />
              </span>
              <span>Importer un cours</span>
              <ChevronRight size={16} />
            </Link>
            <Link to="/bibliotheque/nouveau?type=quote">
              <span className="tile-icon warm">
                <Plus size={18} />
              </span>
              <span>Créer une fiche de citations</span>
              <ChevronRight size={16} />
            </Link>
            <Link to="/bibliotheque?type=reading">
              <span className="tile-icon cool">
                <Layers size={17} />
              </span>
              <span>Lectures linéaires</span>
              <ChevronRight size={16} />
            </Link>
          </section>
        </aside>
      </div>

      <div className="dashboard-bottom">
        <section className="panel followup">
          <div className="widget-heading">
            <span className="tile-icon">
              <Target size={19} />
            </span>
            <h2>À retravailler</h2>
          </div>
          {overview.weak.length ? (
            <ul>
              {overview.weak.slice(0, 4).map((item) => {
                const source = valid.find((record) => record.id === item.exercise.sourceId)
                return (
                  source && (
                    <li key={item.exercise.id}>
                      <Link to={`/bibliotheque/${source.id}`}>{source.title}</Link>
                    </li>
                  )
                )
              })}
            </ul>
          ) : (
            <p className="widget-caption">
              Les connaissances fragiles apparaîtront après vos premières révisions.
            </p>
          )}
        </section>
        <section className="panel followup">
          <div className="widget-heading">
            <span className="tile-icon">
              <CalendarDays size={19} />
            </span>
            <h2>Sessions recommandées</h2>
          </div>
          {dates.length ? (
            <ul>
              {dates.slice(0, 3).map((item) => (
                <li key={item.date}>
                  <Link to="/calendrier">{formatDate(item.date)}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="widget-caption">
              Vos prochaines révisions s’afficheront lorsqu’une fiche sera prête à être travaillée.
            </p>
          )}
        </section>
      </div>
    </div>
  )
}
