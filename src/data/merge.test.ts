import { describe, expect, it } from 'vitest'
import { mergeJson } from './merge'

describe('fusion de versions', () => {
  it('combine deux changements indépendants, y compris dans un même objet', () => {
    const base = { title: 'Avant', fields: { introduction: 'Intro', conclusion: 'Fin' } }
    const local = { ...base, title: 'Après', fields: { ...base.fields, introduction: 'Nouvelle intro' } }
    const remote = { ...base, fields: { ...base.fields, conclusion: 'Nouvelle fin' } }
    expect(mergeJson(base, local, remote)).toEqual({
      value: { title: 'Après', fields: { introduction: 'Nouvelle intro', conclusion: 'Nouvelle fin' } },
      paths: [],
    })
  })

  it('signale un champ modifié des deux côtés et garde la version locale', () => {
    const base = { fields: { introduction: 'Avant' } }
    const local = { fields: { introduction: 'Locale' } }
    const remote = { fields: { introduction: 'Distante' } }
    expect(mergeJson(base, local, remote)).toEqual({ value: local, paths: ['fields › introduction'] })
  })

  it('signale une suppression concurrente avec une modification', () => {
    expect(mergeJson<{ title: string } | null>({ title: 'Avant' }, null, { title: 'Après' })).toEqual({
      value: null,
      paths: ['Fiche entière'],
    })
  })

  it('préserve une suppression indépendante', () => {
    const base = { title: 'Avant', details: 'Détail' }
    const local = { title: 'Avant' }
    const remote = { ...base, title: 'Après' }
    expect(mergeJson(base, local, remote)).toEqual({ value: { title: 'Après' }, paths: [] })
  })
})
