import { useMemo, useState } from 'react'
import { Activity, ArrowRight, Award, BarChart3, Clock, Target, Zap } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { OBJECTS } from '../../model'
import { useStudio } from '../../app/StudioContext'
import { DAY, masteryLabel } from './engine'
import { getReviewOverview, localDate, summarizeAttempts } from './reviewData'
import './review.css'

const periodOptions = [
  { days: 7, label: '7 jours' },
  { days: 30, label: '30 jours' },
  { days: 0, label: 'Année scolaire' },
]
const formatter = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
const duration = (seconds: number) =>
  seconds >= 60 ? `${Math.round(seconds / 60)} min` : `${seconds} s`

export function StatsPage() {
  const { records } = useStudio()
  const [period, setPeriod] = useState(30)
  const [metric, setMetric] = useState<'rate' | 'minutes'>('rate')
  const overview = useMemo(() => getReviewOverview(records), [records])
  const today = new Date()
  const year = today.getMonth() >= 8 ? today.getFullYear() : today.getFullYear() - 1
  const days =
    period || Math.min(366, Math.floor((Date.now() - new Date(year, 8, 1).getTime()) / DAY) + 1)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1)
  const attempts = overview.attempts.filter((attempt) => new Date(attempt.date) >= start)
  const sessions = overview.sessions.filter((session) => new Date(session.endedAt) >= start)
  const completed = sessions.filter((session) => session.finalized && session.attempts.length > 0)
  const stats = summarizeAttempts(attempts, sessions)
  const step = period === 0 ? 7 : period === 30 ? 3 : 1
  const data = Array.from({ length: Math.ceil(days / step) }, (_, index) => {
    const from = new Date(start)
    from.setDate(from.getDate() + index * step)
    const until = new Date(from)
    until.setDate(until.getDate() + step)
    const dayAttempts = attempts.filter(
      (item) => new Date(item.date) >= from && new Date(item.date) < until,
    )
    const daySessions = sessions.filter(
      (item) => new Date(item.endedAt) >= from && new Date(item.endedAt) < until,
    )
    const summary = summarizeAttempts(dayAttempts, daySessions)
    return {
      day: formatter.format(from),
      rate: summary.rate,
      minutes: daySessions.length ? Number((summary.activeSeconds / 60).toFixed(1)) : null,
    }
  })
  const grades = records
    .filter((record) => record.kind === 'copy' && !record.deletedAt)
    .flatMap((record) => {
      const raw = record.fields.grade ?? record.fields.realGrade
      const grade = typeof raw === 'string' && raw.trim() ? Number(raw.replace(',', '.')) : raw
      const rawDate =
        typeof record.fields.date === 'string' && record.fields.date
          ? record.fields.date
          : record.createdAt
      if (
        typeof grade !== 'number' ||
        !Number.isFinite(grade) ||
        grade < 0 ||
        grade > 20 ||
        !Number.isFinite(Date.parse(rawDate)) ||
        new Date(rawDate) < start
      )
        return []
      return [{ id: record.id, title: record.title, date: rawDate, grade }]
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const simulations = records
    .filter(
      (record) => record.kind === 'oral' && !record.deletedAt && new Date(record.createdAt) >= start,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const hasData = Boolean(overview.attempts.length)
  return (
    <section className="review-page">
      <div className="page-heading review-page-heading">
        <div>
          <p className="eyebrow">Suivre</p>
          <h1>Statistiques</h1>
          <p>Mesure la régularité de tes révisions et la maîtrise des cours.</p>
        </div>
      </div>
      <div className="review-period">
        <span>Période</span>
        <div className="review-duration" role="group" aria-label="Période des statistiques">
          {periodOptions.map((option) => (
            <button
              key={option.days}
              type="button"
              aria-pressed={period === option.days}
              onClick={() => setPeriod(option.days)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {!hasData && (
        <article className="panel review-empty review-stats-empty">
          <span className="review-icon">
            <BarChart3 size={22} />
          </span>
          <h2>Ta progression commence ici</h2>
          <p>Les résultats s’afficheront après tes premiers exercices.</p>
          <Link className="button" to="/revisions">
            Ouvrir les révisions <ArrowRight size={17} />
          </Link>
        </article>
      )}
      {hasData && (
        <>
          <div className="review-kpis">
            <article className="panel">
              <span>
                <Clock size={17} /> Temps actif
              </span>
              <strong>{duration(stats.activeSeconds)}</strong>
            </article>
            <article className="panel">
              <span>
                <Activity size={17} /> Sessions terminées
              </span>
              <strong>{completed.length}</strong>
            </article>
            <article className="panel">
              <span>
                <Target size={17} /> Taux de réussite
              </span>
              <strong>{stats.rate === null ? '—' : `${stats.rate} %`}</strong>
            </article>
          </div>
          <article className="panel review-chart">
            <div className="review-bank-heading">
              <div>
                <h2>Évolution des révisions</h2>
                <p>
                  {period === 30
                    ? 'Résultats regroupés par trois jours'
                    : period === 0
                      ? 'Résultats regroupés par semaine'
                      : 'Résultats quotidiens'}
                </p>
              </div>
              <div className="review-duration" role="group" aria-label="Indicateur du graphique">
                <button type="button" aria-pressed={metric === 'rate'} onClick={() => setMetric('rate')}>
                  Réussite
                </button>
                <button
                  type="button"
                  aria-pressed={metric === 'minutes'}
                  onClick={() => setMetric('minutes')}
                >
                  Temps
                </button>
              </div>
            </div>
            {attempts.length || sessions.length ? (
              <div
                className="review-chart-box"
                aria-label={
                  metric === 'rate' ? 'Graphique du taux de réussite' : 'Graphique du temps actif'
                }
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data} margin={{ left: 0, right: 12, top: 10, bottom: 4 }}>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="4 4" />
                    <XAxis dataKey="day" tickLine={false} minTickGap={23} stroke="var(--muted)" />
                    <YAxis
                      width={metric === 'rate' ? 45 : 35}
                      domain={metric === 'rate' ? [0, 100] : [0, 'auto']}
                      unit={metric === 'rate' ? '%' : ''}
                      tickLine={false}
                      stroke="var(--muted)"
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--surface)',
                        borderColor: 'var(--border)',
                        borderRadius: 10,
                      }}
                    />
                    <Line
                      dataKey={metric}
                      name={metric === 'rate' ? 'Réussite (%)' : 'Temps (min)'}
                      stroke="var(--accent)"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      connectNulls
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="review-muted">Aucune révision pendant cette période.</p>
            )}
          </article>
        </>
      )}
      <div className="review-stat-grid">
        <article className="panel review-stat-card">
          <div className="review-card-title">
            <span className="review-icon">
              <Target size={21} />
            </span>
            <div>
              <h2>Maîtrise des objets d’étude</h2>
              <p>Évaluée au fil des réponses et des révisions différées</p>
            </div>
          </div>
          <ul className="review-list review-mastery-list">
            {OBJECTS.map((object) => {
              const info = overview.objects[object.id]
              return (
                <li key={object.id}>
                  <div>
                    <strong>{object.label}</strong>
                    <span>
                      {masteryLabel(info.mastery)}
                      {info.mastery !== null ? ` · ${info.mastery} %` : ''}
                    </span>
                  </div>
                  {info.mastery !== null && (
                    <div
                      className="review-progress-track"
                      role="progressbar"
                      aria-label={`Maîtrise · ${object.label}`}
                      aria-valuenow={info.mastery}
                    >
                      <div style={{ width: `${info.mastery}%` }} />
                    </div>
                  )}
                  {info.count > 0 && (
                    <small>
                      {info.evaluated}/{info.count} fiches évaluées
                    </small>
                  )}
                </li>
              )
            })}
          </ul>
        </article>
        <article className="panel review-stat-card">
          <div className="review-card-title">
            <span className="review-icon review-icon-gold">
              <Zap size={21} />
            </span>
            <div>
              <h2>Niveau {overview.level.level}</h2>
              <p>{overview.xp} XP cumulés</p>
            </div>
          </div>
          <div
            className="review-progress-track"
            role="progressbar"
            aria-label="Progression du niveau"
            aria-valuenow={overview.level.progress}
          >
            <div style={{ width: `${overview.level.progress}%` }} />
          </div>
          <p className="review-muted">{overview.level.remaining} XP jusqu’au niveau suivant</p>
          <h3>Récompenses</h3>
          {overview.badges.length ? (
            <ul className="review-list review-badges">
              {overview.badges.map((badge) => (
                <li key={badge.label}>
                  <Award size={18} />
                  <strong>{badge.label}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="review-muted">Les récompenses apparaissent au fil du travail réalisé.</p>
          )}
        </article>
        <article className="panel review-stat-card">
          <h2>Historique des sessions</h2>
          {completed.length ? (
            <ul className="review-list">
              {completed.slice(0, 12).map((session) => (
                <li key={session.id}>
                  <strong>{formatter.format(new Date(session.endedAt))}</strong>
                  <span>
                    {session.attempts.length} exercice(s) · {duration(session.activeSeconds)} ·{' '}
                    {session.xp} XP
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="review-muted">Aucune session terminée pendant cette période.</p>
          )}
        </article>
        <article className="panel review-stat-card">
          <h2>Notes du professeur</h2>
          {grades.length ? (
            <ul className="review-list">
              {[...grades].reverse().map((grade) => (
                <li key={grade.id}>
                  <strong>{grade.title}</strong>
                  <span>
                    {formatter.format(new Date(grade.date))} · {grade.grade.toLocaleString('fr-FR')} / 20
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="review-muted">Aucune note scolaire renseignée pendant cette période.</p>
          )}
          <h3>Simulations orales</h3>
          {simulations.length ? (
            <ul className="review-list">
              {simulations.slice(0, 6).map((item) => (
                <li key={item.id}>
                  <strong>{item.title}</strong>
                  <span>{localDate(new Date(item.createdAt))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="review-muted">Aucune simulation enregistrée pendant cette période.</p>
          )}
        </article>
      </div>
    </section>
  )
}
