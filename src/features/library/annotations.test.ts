import { describe, expect, it } from 'vitest'
import { lineAtOffset, makeAnchor, resolveAnchor, sourceLines, verifyQuote } from './annotations'

describe('annotations des lectures linéaires', () => {
  it('conserve les numéros et les positions des passages avec plusieurs types de saut de ligne', () => {
    const source = 'Début\r\n\r\nExtrait\rSuite\n'
    expect(sourceLines(source)).toEqual([
      { text: 'Début', offset: 0 },
      { text: '', offset: 7 },
      { text: 'Extrait', offset: 9 },
      { text: 'Suite', offset: 17 },
      { text: '', offset: 23 },
    ])
    expect(lineAtOffset(source, source.indexOf('Extrait'), 98)).toBe(100)
    expect(lineAtOffset(source, source.indexOf('Suite'), 98)).toBe(101)
  })

  it('retrouve le passage après une insertion avant sa position initiale', () => {
    const source = 'Première ligne.\nPassage choisi, à annoter.\nDernière ligne.'
    const start = source.indexOf('Passage choisi')
    const anchor = makeAnchor(source, start, start + 'Passage choisi'.length)
    const updated = 'Nouvelle ligne.\n' + source
    expect(resolveAnchor(updated, anchor)).toBe(updated.indexOf('Passage choisi'))
    expect(lineAtOffset(updated, resolveAnchor(updated, anchor) ?? 0, 5)).toBe(7)
  })

  it('préfère le même contexte lorsque le passage existe plusieurs fois', () => {
    const source = 'Première occurrence du terme. Word ici.\nAutre paragraphe.'
    const start = source.indexOf('Word')
    const anchor = makeAnchor(source, start, start + 4)
    const updated = source + '\nUne nouvelle utilisation de Word en fin de texte.'
    expect(resolveAnchor(updated, anchor)).toBe(start)
  })

  it('demande un repositionnement quand le passage est ambigu ou modifié', () => {
    const source = 'Un mot rare à retrouver.'
    const start = source.indexOf('mot rare')
    const anchor = makeAnchor(source, start, start + 'mot rare'.length)
    expect(resolveAnchor('Le mot rare ou le mot rare.', anchor)).toBeUndefined()
    expect(resolveAnchor('Un mot changé à retrouver.', anchor)).toBeUndefined()
  })
})

describe('vérification des citations', () => {
  it('compte les occurrences exactes et garde leur emplacement', () => {
    expect(verifyQuote('Amorce.\nABC une fois.\nABC deux fois.', 'ABC')).toMatchObject({
      exact: true,
      matches: 2,
      line: 2,
    })
  })

  it('signale une différence d’espacement et conserve la forme de la source', () => {
    expect(verifyQuote('Introduction.\nLe passage\nexact. Fin.', 'Le passage exact.')).toMatchObject({
      exact: false,
      matches: 0,
      suggestion: 'Le passage\nexact.',
      line: 2,
    })
  })

  it('ne propose pas de formulation absente de la source', () => {
    expect(verifyQuote('Le passage exact.', 'Le passage possible.')).toEqual({
      exact: false,
      matches: 0,
    })
  })
})
