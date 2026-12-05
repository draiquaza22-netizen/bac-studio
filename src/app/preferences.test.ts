import { describe, expect, it } from 'vitest'
import { preferencesFrom } from './preferences'

describe('Préférences de l’espace', () => {
  it('protège les réglages contre des valeurs importées du mauvais type', () => {
    const preferences = preferencesFrom({
      name: false,
      theme: 'pink',
      days: {},
      minutes: 11,
      oralDate: 'non renseignée',
      writtenDate: '',
    })
    expect(preferences).toMatchObject({
      name: '',
      theme: 'auto',
      days: [1, 3, 6],
      minutes: 15,
      oralDate: '',
      writtenDate: '',
    })
  })
  it('conserve les préférences valides et limite la première partie à la durée totale', () => {
    expect(
      preferencesFrom({ name: 'Camille', oralMinutes: 10, firstOralMinutes: 12, days: [] }),
    ).toMatchObject({ name: 'Camille', oralMinutes: 10, firstOralMinutes: 9, days: [] })
  })
})
