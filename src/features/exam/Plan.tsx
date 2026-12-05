import { useState, type DragEvent, type FormEvent } from 'react'
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from 'lucide-react'
import { fieldText, KINDS, normalized, type StudioRecord } from '../../model'
import {
  ExamBack,
  ExamCard,
  ExamHeading,
  isObject,
  recordValues,
  useExamRecords,
  useOperation,
} from './shared'

interface Subsection {
  id: string
  title: string
  idea: string
  arguments: string
  analysis: string
  paragraph: string
  keywords: string
  links: string[]
}

interface Section {
  id: string
  title: string
  sections: Subsection[]
}

function subsectionShape(value: unknown): value is Subsection {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    Array.isArray(value.links) &&
    value.links.every((id) => typeof id === 'string') &&
    ['idea', 'arguments', 'analysis', 'paragraph', 'keywords'].every(
      (key) => typeof value[key] === 'string',
    )
  )
}

function sectionShape(value: unknown): value is Section {
  return (
    isObject(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    Array.isArray(value.sections) &&
    value.sections.every(subsectionShape)
  )
}

function moveItem<T>(items: T[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return items
  const updated = [...items]
  const [moved] = updated.splice(from, 1)
  updated.splice(to, 0, moved)
  return updated
}

const origins = ['Personnel', 'Professeur', 'Variante'] as const
const fields = [
  ['subject', 'Sujet'],
  ['analysis', 'Analyse du sujet'],
  ['question', 'Problématique'],
  ['introduction', 'Introduction'],
  ['conclusion', 'Conclusion'],
] as const
const subsectionFields = [
  ['idea', 'Idée principale'],
  ['arguments', 'Arguments détaillés'],
  ['analysis', 'Analyse des citations'],
  ['paragraph', 'Paragraphe rédigé'],
  ['keywords', 'Mots-clés à mémoriser'],
] as const

export function PlanEditor({ existing, onBack }: { existing?: StudioRecord; onBack: () => void }) {
  const { records, save, remove } = useExamRecords()
  const operation = useOperation()
  const [title, setTitle] = useState(existing?.title ?? '')
  const [work, setWork] = useState(
    existing?.links.find((id) => records.some((item) => item.id === id && item.kind === 'work')) ?? '',
  )
  const [origin, setOrigin] = useState(
    existing ? fieldText(existing, 'origin') || 'Personnel' : 'Personnel',
  )
  const [details, setDetails] = useState(() =>
    Object.fromEntries(
      fields.map(([key]) => [
        key,
        existing ? fieldText(existing, key) || (key === 'subject' ? existing.body : '') : '',
      ]),
    ),
  )
  const [sections, setSections] = useState<Section[]>(() =>
    recordValues(existing?.fields.sections, sectionShape),
  )
  const [dragged, setDragged] = useState<{ index: number; parent?: string }>()
  const [search, setSearch] = useState('')
  const works = records.filter((record) => record.kind === 'work')
  const related = records.filter((record) =>
    ['quote', 'argument', 'character', 'theme'].includes(record.kind),
  )
  const selectedWork = works.find((record) => record.id === work)

  function setSection(index: number, update: Partial<Section>) {
    setSections((current) =>
      current.map((section, at) => (at === index ? { ...section, ...update } : section)),
    )
  }

  function setSubsection(part: number, at: number, update: Partial<Subsection>) {
    setSections((current) =>
      current.map((section, index) =>
        index === part
          ? {
              ...section,
              sections: section.sections.map((entry, subIndex) =>
                subIndex === at ? { ...entry, ...update } : entry,
              ),
            }
          : section,
      ),
    )
  }

  function addSection() {
    setSections((current) => [...current, { id: crypto.randomUUID(), title: '', sections: [] }])
  }

  function addSubsection(index: number) {
    const next = {
      id: crypto.randomUUID(),
      title: '',
      idea: '',
      arguments: '',
      analysis: '',
      paragraph: '',
      keywords: '',
      links: [],
    }
    setSection(index, { sections: [...sections[index].sections, next] })
  }

  function beginDrag(event: DragEvent<HTMLButtonElement>, index: number, parent?: string) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
    setDragged({ index, parent })
  }

  function drop(event: DragEvent<HTMLElement>, index: number, part?: number) {
    event.preventDefault()
    event.stopPropagation()
    const parent = part === undefined ? undefined : sections[part].id
    if (dragged && dragged.parent === parent) {
      if (part === undefined) setSections((current) => moveItem(current, dragged.index, index))
      else setSection(part, { sections: moveItem(sections[part].sections, dragged.index, index) })
    }
    setDragged(undefined)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!title.trim()) return
    await operation.run(async () => {
      const oldSections = recordValues(existing?.fields.sections, sectionShape)
      const managed = new Set(
        oldSections.flatMap((section) => section.sections.flatMap((entry) => entry.links)),
      )
      const oldWork = existing?.links.find((id) => works.some((item) => item.id === id))
      const links = Array.from(
        new Set([
          ...sections.flatMap((section) => section.sections.flatMap((subsection) => subsection.links)),
          ...(selectedWork ? [selectedWork.id] : []),
          ...(existing?.links.filter((id) => id !== oldWork && !managed.has(id)) ?? []),
        ]),
      )
      await save({
        id: existing?.id,
        kind: 'plan',
        title: title.trim(),
        body: details.subject,
        objectId: selectedWork?.objectId ?? existing?.objectId,
        fields: { ...existing?.fields, ...details, origin, sections },
        links,
      })
      onBack()
    })
  }

  return (
    <>
      <ExamBack onClick={onBack} />
      <ExamHeading eyebrow="Dissertation" title={existing ? 'Modifier le plan' : 'Construire un plan'} />
      <form className="exam-stack" onSubmit={(event) => void submit(event)}>
        <ExamCard title="Cadre du plan">
          <div className="exam-grid exam-grid-two">
            <label>
              Titre du plan
              <input
                required
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label>
              Œuvre
              <select value={work} onChange={(event) => setWork(event.target.value)}>
                <option value="">Aucune œuvre associée</option>
                {works.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Provenance
              <select value={origin} onChange={(event) => setOrigin(event.target.value)}>
                {origins.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            {fields.map(([key, label]) => (
              <label key={key} className={key === 'conclusion' ? 'exam-span' : undefined}>
                {label}
                <textarea
                  rows={key === 'introduction' || key === 'conclusion' ? 4 : 2}
                  value={details[key]}
                  onChange={(event) => setDetails({ ...details, [key]: event.target.value })}
                />
              </label>
            ))}
          </div>
        </ExamCard>
        <section className="exam-stack" aria-labelledby="plan-structure">
          <div className="exam-row">
            <h2 id="plan-structure">Parties et sous-parties</h2>
            <button type="button" className="button secondary" onClick={addSection}>
              <Plus size={16} /> Ajouter une partie
            </button>
          </div>
          {related.length > 10 && (
            <label>
              Filtrer les connaissances à associer
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
          )}
          {sections.map((section, part) => (
            <article
              key={section.id}
              className="exam-card exam-stack"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => drop(event, part)}
            >
              <div className="exam-row">
                <h3>Partie {part + 1}</h3>
                <div className="exam-actions">
                  <button
                    type="button"
                    className="exam-icon"
                    aria-label="Glisser cette partie"
                    draggable
                    onDragStart={(event) => beginDrag(event, part)}
                    onDragEnd={() => setDragged(undefined)}
                  >
                    <GripVertical size={17} />
                  </button>
                  <button
                    type="button"
                    className="exam-icon"
                    aria-label="Monter cette partie"
                    disabled={part === 0}
                    onClick={() => setSections(moveItem(sections, part, part - 1))}
                  >
                    <ArrowUp size={17} />
                  </button>
                  <button
                    type="button"
                    className="exam-icon"
                    aria-label="Descendre cette partie"
                    disabled={part === sections.length - 1}
                    onClick={() => setSections(moveItem(sections, part, part + 1))}
                  >
                    <ArrowDown size={17} />
                  </button>
                  <button
                    type="button"
                    className="exam-icon"
                    aria-label="Supprimer cette partie"
                    onClick={() => {
                      if (
                        (!section.title && !section.sections.length) ||
                        window.confirm('Supprimer cette partie et ses sous-parties ?')
                      )
                        setSections(sections.filter((item) => item.id !== section.id))
                    }}
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
              <label>
                Titre de la partie
                <input
                  required
                  value={section.title}
                  onChange={(event) => setSection(part, { title: event.target.value })}
                />
              </label>
              {section.sections.map((entry, index) => (
                <div
                  key={entry.id}
                  className="exam-section-inner exam-stack"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => drop(event, index, part)}
                >
                  <div className="exam-row">
                    <h4>
                      Sous-partie {part + 1}.{index + 1}
                    </h4>
                    <div className="exam-actions">
                      <button
                        type="button"
                        className="exam-icon"
                        aria-label="Glisser cette sous-partie"
                        draggable
                        onDragStart={(event) => beginDrag(event, index, section.id)}
                        onDragEnd={() => setDragged(undefined)}
                      >
                        <GripVertical size={17} />
                      </button>
                      <button
                        type="button"
                        className="exam-icon"
                        aria-label="Monter cette sous-partie"
                        disabled={index === 0}
                        onClick={() =>
                          setSection(part, { sections: moveItem(section.sections, index, index - 1) })
                        }
                      >
                        <ArrowUp size={17} />
                      </button>
                      <button
                        type="button"
                        className="exam-icon"
                        aria-label="Descendre cette sous-partie"
                        disabled={index === section.sections.length - 1}
                        onClick={() =>
                          setSection(part, { sections: moveItem(section.sections, index, index + 1) })
                        }
                      >
                        <ArrowDown size={17} />
                      </button>
                      <button
                        type="button"
                        className="exam-icon"
                        aria-label="Supprimer cette sous-partie"
                        onClick={() => {
                          if (
                            (!entry.title &&
                              !entry.links.length &&
                              !subsectionFields.some(([key]) => entry[key])) ||
                            window.confirm('Supprimer cette sous-partie ?')
                          ) {
                            setSection(part, {
                              sections: section.sections.filter((item) => item.id !== entry.id),
                            })
                          }
                        }}
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  </div>
                  <label>
                    Titre de la sous-partie
                    <input
                      required
                      value={entry.title}
                      onChange={(event) => setSubsection(part, index, { title: event.target.value })}
                    />
                  </label>
                  <div className="exam-grid exam-grid-two">
                    {subsectionFields.map(([key, label]) => (
                      <label key={key}>
                        {label}
                        <textarea
                          rows={2}
                          value={entry[key]}
                          onChange={(event) => setSubsection(part, index, { [key]: event.target.value })}
                        />
                      </label>
                    ))}
                  </div>
                  {related.length > 0 && (
                    <details>
                      <summary>Connaissances associées ({entry.links.length})</summary>
                      <div className="exam-relation-list">
                        {related
                          .filter(
                            (item) =>
                              normalized(item.title).includes(normalized(search)) ||
                              entry.links.includes(item.id),
                          )
                          .map((item) => (
                            <label key={item.id} className="exam-check">
                              <input
                                type="checkbox"
                                checked={entry.links.includes(item.id)}
                                onChange={(event) =>
                                  setSubsection(part, index, {
                                    links: event.target.checked
                                      ? [...entry.links, item.id]
                                      : entry.links.filter((id) => id !== item.id),
                                  })
                                }
                              />
                              <span>
                                {item.title} <small className="exam-muted">{KINDS[item.kind]}</small>
                              </span>
                            </label>
                          ))}
                      </div>
                    </details>
                  )}
                </div>
              ))}
              <div>
                <button type="button" className="button secondary" onClick={() => addSubsection(part)}>
                  <Plus size={16} /> Ajouter une sous-partie
                </button>
              </div>
            </article>
          ))}
        </section>
        <div className="exam-actions">
          <button type="submit" className="button" disabled={operation.busy}>
            Enregistrer le plan
          </button>
          {existing && (
            <button
              type="button"
              className="button secondary"
              disabled={operation.busy}
              onClick={() => {
                if (window.confirm('Placer ce plan dans la corbeille ?'))
                  void operation.run(async () => {
                    await remove(existing.id)
                    onBack()
                  })
              }}
            >
              Mettre à la corbeille
            </button>
          )}
        </div>
        {operation.error && (
          <p className="exam-error" role="alert">
            {operation.error}
          </p>
        )}
      </form>
    </>
  )
}
