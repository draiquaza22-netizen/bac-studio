import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ExternalLink, FileText, Focus, Highlighter, Plus, ScanLine } from 'lucide-react'
import { Link } from 'react-router-dom'
import { fieldText, normalized, type RecordInput, type StudioRecord } from '../../model'
import { ExamClock, useSecondsLeft } from './Controls'
import { deadlineAfter, displayDate, markObservations, standardTiming, wordCount } from './model'
import { PlanEditor } from './Plan'
import { annales, CopyEditor, exerciseLabel, subjectType, TopicEditor } from './WrittenRecords'
import {
  asMinutes,
  DraftStatus,
  ExamBack,
  ExamCard,
  ExamChoices,
  ExamEmpty,
  ExamHeading,
  ExamRecordRow,
  relationLabel,
  useExamRecords,
  useExamSettings,
  useOperation,
  useSaveDraft,
} from './shared'
import './exam.css'

const tabs = [
  ['practice', 'Entraînements'],
  ['plans', 'Plans'],
  ['topics', 'Annales et sujets'],
  ['copies', 'Copies scolaires'],
] as const
type Section = (typeof tabs)[number][0]

function StartWriting({ onStart }: { onStart: (record: StudioRecord) => void }) {
  const { records, save } = useExamRecords()
  const settings = useExamSettings()
  const operation = useOperation()
  const [type, setType] = useState('dissertation')
  const [topic, setTopic] = useState('')
  const [prompt, setPrompt] = useState('')
  const [conditions, setConditions] = useState(true)
  const [timed, setTimed] = useState(true)
  const minutes = asMinutes(settings.writtenMinutes, standardTiming.written)
  const matching = records.filter(
    (record) => record.kind === 'topic' && subjectType(record.fields.type) === type,
  )
  const selected = matching.find((record) => record.id === topic)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const subject = selected?.body ?? prompt
    if (!subject.trim()) return
    const id = crypto.randomUUID()
    await operation.run(async () => {
      const current = new Date()
      const links = selected
        ? [
            selected.id,
            ...selected.links.filter((link) =>
              records.some((item) => item.id === link && item.kind === 'document'),
            ),
          ]
        : []
      const record = await save({
        id,
        kind: 'writing',
        title:
          selected?.title ??
          `${exerciseLabel[subjectType(type)]} — ${displayDate(current.toISOString())}`,
        body: '',
        objectId: selected?.objectId,
        links,
        fields: {
          type,
          prompt: subject,
          conditions,
          draft: '',
          startedAt: current.toISOString(),
          deadline: timed || conditions ? deadlineAfter(minutes, current.getTime()) : '',
        },
      })
      onStart(record)
    })
  }

  return (
    <ExamCard className="exam-practice-card">
      <div className="exam-practice-intro">
        <span className="exam-feature-icon">
          <FileText size={22} />
        </span>
        <div>
          <h2>Démarrer une composition</h2>
          <p className="exam-muted">
            Rédige un commentaire ou une dissertation à partir d’un sujet personnel ou d’une annale
            enregistrée.
          </p>
        </div>
      </div>
      <form className="exam-stack" onSubmit={(event) => void submit(event)}>
        <div className="exam-grid exam-grid-two">
          <label>
            Exercice
            <select
              value={type}
              onChange={(event) => {
                setType(event.target.value)
                setTopic('')
              }}
            >
              <option value="dissertation">Dissertation</option>
              <option value="commentaire">Commentaire</option>
            </select>
          </label>
          <label>
            Sujet
            <select value={topic} onChange={(event) => setTopic(event.target.value)}>
              <option value="">Saisir un énoncé</option>
              {matching.map((record) => (
                <option value={record.id} key={record.id}>
                  {record.title}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!selected && (
          <label>
            Énoncé
            <textarea
              required
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              rows={3}
              placeholder={
                type === 'commentaire'
                  ? 'Ajoute l’extrait et la consigne de commentaire.'
                  : 'Saisis le sujet à traiter.'
              }
            />
          </label>
        )}
        <label className="exam-check">
          <input
            type="checkbox"
            checked={conditions}
            onChange={(event) => setConditions(event.target.checked)}
          />{' '}
          Conditions réelles
        </label>
        {!conditions && (
          <label className="exam-check">
            <input
              type="checkbox"
              checked={timed}
              onChange={(event) => setTimed(event.target.checked)}
            />{' '}
            Chronométrer la composition
          </label>
        )}
        <div className="exam-actions">
          <button type="submit" className="button" disabled={operation.busy}>
            Commencer la composition
          </button>
          {(timed || conditions) && (
            <span className="exam-muted">{minutes} min · Brouillon sauvegardé</span>
          )}
        </div>
        {operation.error && (
          <p className="exam-error" role="alert">
            {operation.error}
          </p>
        )}
      </form>
    </ExamCard>
  )
}

function ActiveWriting({ record, onBack }: { record: StudioRecord; onBack: () => void }) {
  const { records, save } = useExamRecords()
  const [draft, setDraft] = useState(fieldText(record, 'draft'))
  const [text, setText] = useState(record.body)
  const [completedAt, setCompletedAt] = useState(fieldText(record, 'completedAt'))
  const [focus, setFocus] = useState(false)
  const [comments, setComments] = useState(fieldText(record, 'selfFeedback'))
  const [teacherNote, setTeacherNote] = useState(String(record.fields.teacherNote ?? ''))
  const [highlight, setHighlight] = useState('')
  const [observations, setObservations] = useState(fieldText(record, 'observations'))
  const [commentPlan, setCommentPlan] = useState(fieldText(record, 'commentPlan'))
  const [commentIntro, setCommentIntro] = useState(fieldText(record, 'commentIntro'))
  const subjectElement = useRef<HTMLParagraphElement>(null)
  const deadline = fieldText(record, 'deadline') || undefined
  const seconds = useSecondsLeft(completedAt ? undefined : deadline)
  const timedOut = seconds === 0
  const conditions = record.fields.conditions === true
  const operation = useOperation()
  const draftSaver = useSaveDraft(save)
  const { flush } = draftSaver
  const topic = records.find((item) => record.links.includes(item.id) && item.kind === 'topic')
  const documents = records.filter((item) => record.links.includes(item.id) && item.kind === 'document')
  const type = subjectType(record.fields.type)
  const prompt = fieldText(record, 'prompt')
  const commentaryTools = !completedAt && !conditions && !focus && type === 'commentaire'

  function snapshot(content = text, scratch = draft, extra: Record<string, unknown> = {}): RecordInput {
    return {
      ...record,
      body: content,
      fields: { ...record.fields, draft: scratch, observations, commentPlan, commentIntro, ...extra },
    }
  }

  useEffect(() => {
    if (!timedOut || completedAt || !deadline) return
    setCompletedAt(deadline)
    setFocus(false)
    void flush({
      ...record,
      body: text,
      fields: {
        ...record.fields,
        draft,
        observations,
        commentPlan,
        commentIntro,
        completedAt: deadline,
      },
    })
  }, [
    commentIntro,
    commentPlan,
    completedAt,
    deadline,
    draft,
    flush,
    observations,
    record,
    text,
    timedOut,
  ])

  function annotate(passage: string) {
    const exact = passage.trim()
    if (!exact || !prompt.includes(exact)) return
    const next = [observations, `Passage — ${exact}\nProcédé — \nInterprétation — `]
      .filter(Boolean)
      .join('\n\n')
    setObservations(next)
    setHighlight('')
    draftSaver.defer(snapshot(text, draft, { observations: next }))
  }

  function annotateSelection() {
    const selection = window.getSelection()
    if (
      selection?.anchorNode &&
      selection?.focusNode &&
      subjectElement.current?.contains(selection.anchorNode) &&
      subjectElement.current.contains(selection.focusNode)
    ) {
      annotate(selection.toString())
      selection.removeAllRanges()
    }
  }

  function finish() {
    if (!window.confirm('Terminer la composition et enregistrer le texte final ?')) return
    const timestamp = new Date().toISOString()
    void operation.run(async () => {
      if (!(await flush(snapshot(text, draft, { completedAt: timestamp })))) throw new Error('save')
      setCompletedAt(timestamp)
      setFocus(false)
    })
  }

  function storeFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void operation.run(async () => {
      await save(
        snapshot(text, draft, {
          completedAt,
          selfFeedback: comments,
          teacherNote: teacherNote === '' ? null : Number(teacherNote),
        }),
      )
    })
  }

  return (
    <div className={focus ? 'exam-focus' : undefined}>
      <ExamBack onClick={onBack} />
      <ExamHeading eyebrow={exerciseLabel[type]} title={record.title}>
        {seconds !== undefined && !completedAt && <ExamClock seconds={seconds} />}
        {!completedAt && (
          <button className="button secondary" onClick={() => setFocus(!focus)}>
            <Focus size={17} /> {focus ? 'Quitter le mode concentration' : 'Mode concentration'}
          </button>
        )}
      </ExamHeading>
      <div className="exam-stack">
        <ExamCard title="Sujet">
          <p className="exam-pre" ref={subjectElement}>
            {type === 'commentaire' && !conditions
              ? markObservations(prompt, observations).map((part) =>
                  part.marked ? (
                    <mark key={part.start}>{part.text}</mark>
                  ) : (
                    <span key={part.start}>{part.text}</span>
                  ),
                )
              : prompt}
          </p>
          {commentaryTools && (
            <div className="exam-actions">
              <button
                type="button"
                className="button secondary"
                onPointerDown={(event) => {
                  if (event.pointerType === 'mouse') event.preventDefault()
                }}
                onClick={annotateSelection}
              >
                <Highlighter size={16} /> Annoter la sélection
              </button>
              <span className="exam-muted">
                Sélectionne un passage du texte ou saisis-le ci-dessous.
              </span>
            </div>
          )}
          {documents.length > 0 && (
            <ul>
              {documents.map((document) => (
                <li key={document.id}>
                  <Link to={`/bibliotheque/${document.id}`}>{document.title}</Link>
                </li>
              ))}
            </ul>
          )}
        </ExamCard>
        {commentaryTools && (
          <ExamCard title="Des observations au plan">
            <label>
              Passage à analyser
              <input
                value={highlight}
                onChange={(event) => setHighlight(event.target.value)}
                placeholder="Colle un passage précis du texte"
              />
            </label>
            <button
              type="button"
              className="button secondary"
              disabled={!highlight.trim() || !prompt.includes(highlight.trim())}
              onClick={() => annotate(highlight)}
            >
              Ajouter un passage
            </button>
            {highlight.trim() && !prompt.includes(highlight.trim()) && (
              <p className="exam-muted">Ce passage ne correspond pas au texte du sujet.</p>
            )}
            <label>
              Relevé de procédés et interprétations
              <textarea
                rows={5}
                value={observations}
                onChange={(event) => {
                  setObservations(event.target.value)
                  draftSaver.defer(snapshot(text, draft, { observations: event.target.value }))
                }}
              />
            </label>
            <label>
              Axes et plan du commentaire
              <textarea
                rows={4}
                value={commentPlan}
                onChange={(event) => {
                  setCommentPlan(event.target.value)
                  draftSaver.defer(snapshot(text, draft, { commentPlan: event.target.value }))
                }}
              />
            </label>
            <label>
              Introduction préparatoire
              <textarea
                rows={4}
                value={commentIntro}
                onChange={(event) => {
                  setCommentIntro(event.target.value)
                  draftSaver.defer(snapshot(text, draft, { commentIntro: event.target.value }))
                }}
              />
            </label>
          </ExamCard>
        )}
        <ExamCard title="Brouillon">
          <label>
            Notes de préparation
            <textarea
              readOnly={Boolean(completedAt)}
              rows={5}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                draftSaver.defer(snapshot(text, event.target.value))
              }}
            />
          </label>
        </ExamCard>
        <ExamCard>
          <div className="exam-row">
            <h2>Composition</h2>
            <span className="exam-muted">{wordCount(text)} mots</span>
          </div>
          <label>
            Rédaction
            <textarea
              className="exam-writing-area"
              readOnly={Boolean(completedAt)}
              rows={14}
              value={text}
              onChange={(event) => {
                setText(event.target.value)
                draftSaver.defer(snapshot(event.target.value))
              }}
            />
          </label>
          <div className="exam-row">
            <DraftStatus
              status={draftSaver.status}
              retry={() => {
                void flush()
              }}
            />
            {!completedAt && (
              <button className="button" disabled={operation.busy} onClick={finish}>
                Terminer la composition
              </button>
            )}
            {completedAt && <span>Terminée le {displayDate(completedAt)}</span>}
          </div>
        </ExamCard>
        {completedAt && type === 'commentaire' && (observations || commentPlan || commentIntro) && (
          <ExamCard title="Préparation du commentaire">
            <div>
              <h3>Observations</h3>
              <p className="exam-pre">{observations || 'Aucune observation'}</p>
            </div>
            <div>
              <h3>Axes et plan</h3>
              <p className="exam-pre">{commentPlan || 'Aucun axe enregistré'}</p>
            </div>
            <div>
              <h3>Introduction préparatoire</h3>
              <p className="exam-pre">{commentIntro || 'Aucune introduction enregistrée'}</p>
            </div>
          </ExamCard>
        )}
        {completedAt && (
          <ExamCard title="Relire et corriger">
            {topic && fieldText(topic, 'correction') && (
              <details>
                <summary>Correction ou pistes enregistrées avec le sujet</summary>
                <p className="exam-pre">{fieldText(topic, 'correction')}</p>
              </details>
            )}
            <form className="exam-stack" onSubmit={storeFeedback}>
              <label>
                Bilan personnel
                <textarea
                  rows={4}
                  value={comments}
                  onChange={(event) => setComments(event.target.value)}
                  placeholder="Relis la problématique, la progression du plan, le choix des preuves et la précision des analyses."
                />
              </label>
              <label>
                Note donnée par le professeur sur 20
                <input
                  type="number"
                  min={0}
                  max={20}
                  step="0.01"
                  value={teacherNote}
                  onChange={(event) => setTeacherNote(event.target.value)}
                />
              </label>
              <div>
                <button className="button secondary" disabled={operation.busy} type="submit">
                  Enregistrer le bilan
                </button>
              </div>
            </form>
          </ExamCard>
        )}
        {operation.error && (
          <p className="exam-error" role="alert">
            {operation.error}
          </p>
        )}
      </div>
    </div>
  )
}

export function WritingPage() {
  const { records, save } = useExamRecords()
  const operation = useOperation()
  const [section, setSection] = useState<Section>('practice')
  const [editing, setEditing] = useState<string>()
  const [work, setWork] = useState('')
  const [search, setSearch] = useState('')
  const selected = records.find((record) => record.id === editing)
  const writings = records
    .filter((record) => record.kind === 'writing')
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
  const plans = records.filter(
    (record) =>
      record.kind === 'plan' &&
      (!work || record.links.includes(work)) &&
      normalized(`${record.title} ${record.body}`).includes(normalized(search)),
  )
  const topics = records.filter((record) => record.kind === 'topic')
  const copies = records.filter((record) => record.kind === 'copy')

  if (editing && section === 'plans') {
    return <PlanEditor key={editing} existing={selected} onBack={() => setEditing(undefined)} />
  }
  if (editing && section === 'topics') {
    return <TopicEditor key={editing} existing={selected} onBack={() => setEditing(undefined)} />
  }
  if (editing && section === 'copies') {
    return <CopyEditor key={editing} existing={selected} onBack={() => setEditing(undefined)} />
  }
  if (selected?.kind === 'writing' && section === 'practice') {
    return <ActiveWriting key={selected.id} record={selected} onBack={() => setEditing(undefined)} />
  }

  return (
    <div className="exam-stack exam-page">
      <ExamHeading
        eyebrow="Épreuve écrite"
        title="Préparation de l’écrit"
        description="Construis tes plans, organise tes sujets et entraîne-toi à ton rythme."
      />
      <ExamChoices
        choices={tabs}
        value={section}
        onChange={setSection}
        label="Espaces de préparation de l’écrit"
      />
      {section === 'practice' && (
        <>
          <StartWriting onStart={(record) => setEditing(record.id)} />
          {writings.length > 0 && (
            <ExamCard title="Tes compositions">
              {writings.map((record) => (
                <ExamRecordRow
                  key={record.id}
                  title={record.title}
                  detail={`${exerciseLabel[subjectType(record.fields.type)]} · ${fieldText(record, 'completedAt') || (fieldText(record, 'deadline') && Date.parse(fieldText(record, 'deadline')) <= Date.now()) ? 'Terminée' : 'En cours'}`}
                  onOpen={() => setEditing(record.id)}
                />
              ))}
            </ExamCard>
          )}
        </>
      )}
      {section === 'plans' && (
        <ExamCard>
          <div className="exam-row">
            <h2>Plans de dissertation</h2>
            <button type="button" className="button" onClick={() => setEditing('new')}>
              <Plus size={16} /> Nouveau plan
            </button>
          </div>
          {records.some((record) => record.kind === 'plan') && (
            <div className="exam-grid exam-grid-two">
              <label>
                Filtrer par œuvre
                <select value={work} onChange={(event) => setWork(event.target.value)}>
                  <option value="">Toutes les œuvres</option>
                  {records
                    .filter((item) => item.kind === 'work')
                    .map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.title}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Rechercher un plan
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            </div>
          )}
          {plans.length ? (
            plans.map((record) => (
              <div key={record.id} className="exam-plan-row">
                <ExamRecordRow
                  title={record.title}
                  detail={[relationLabel(record, records, 'work'), fieldText(record, 'origin')]
                    .filter(Boolean)
                    .join(' · ')}
                  onOpen={() => setEditing(record.id)}
                />
                <button
                  type="button"
                  className="button ghost"
                  disabled={operation.busy}
                  onClick={() => {
                    void operation.run(async () => {
                      const variant = await save({
                        ...record,
                        id: crypto.randomUUID(),
                        title: `Variante — ${record.title}`.slice(0, 200),
                        fields: { ...record.fields, origin: 'Variante' },
                        links: Array.from(new Set([...record.links, record.id])),
                      })
                      setEditing(variant.id)
                    })
                  }}
                >
                  Créer une variante
                </button>
              </div>
            ))
          ) : (
            <p className="exam-muted">
              Aucun plan à afficher. Ajoute des parties, des sous-parties et des citations de ta
              bibliothèque.
            </p>
          )}
          {operation.error && (
            <p className="exam-error" role="alert">
              {operation.error}
            </p>
          )}
          <p>
            <Link to="/bibliotheque?type=argument">Voir les arguments dans la bibliothèque</Link>
          </p>
        </ExamCard>
      )}
      {section === 'topics' && (
        <>
          <div className="exam-actions">
            <button type="button" className="button" onClick={() => setEditing('new')}>
              <Plus size={16} /> Ajouter un sujet
            </button>
            <a className="button secondary" href={annales} target="_blank" rel="noreferrer">
              Annales Éduscol <ExternalLink size={15} />
            </a>
          </div>
          {(['officiel', 'personnel'] as const).map((origin) => {
            const matching = topics.filter(
              (record) => (record.fields.origin === 'officiel') === (origin === 'officiel'),
            )
            return (
              <ExamCard
                key={origin}
                title={origin === 'officiel' ? 'Annales officielles' : 'Sujets personnels'}
              >
                {matching.length ? (
                  matching.map((record) => (
                    <ExamRecordRow
                      key={record.id}
                      title={record.title}
                      detail={[
                        exerciseLabel[subjectType(record.fields.type)],
                        fieldText(record, 'year'),
                        fieldText(record, 'session'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                      onOpen={() => setEditing(record.id)}
                    />
                  ))
                ) : (
                  <p className="exam-muted">Aucun sujet enregistré dans cette catégorie.</p>
                )}
              </ExamCard>
            )
          })}
        </>
      )}
      {section === 'copies' && (
        <>
          <div className="exam-actions">
            <button type="button" className="button" onClick={() => setEditing('new')}>
              <Plus size={16} /> Ajouter une copie
            </button>
          </div>
          {copies.length ? (
            <ExamCard title="Historique des copies">
              {copies.map((record) => (
                <ExamRecordRow
                  key={record.id}
                  title={record.title}
                  detail={[
                    exerciseLabel[subjectType(record.fields.type)],
                    fieldText(record, 'date') ? displayDate(fieldText(record, 'date')) : '',
                    typeof record.fields.grade === 'number'
                      ? `${record.fields.grade}/20 · Note du professeur`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onOpen={() => setEditing(record.id)}
                />
              ))}
            </ExamCard>
          ) : (
            <ExamEmpty title="Aucune copie enregistrée">
              <p className="exam-muted">
                <ScanLine size={17} /> Ajoute une copie, sa note et les remarques de ton professeur pour
                suivre tes progrès.
              </p>
            </ExamEmpty>
          )}
        </>
      )}
    </div>
  )
}
