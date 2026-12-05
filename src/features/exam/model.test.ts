import { describe, expect, it } from 'vitest'
import { deadlineAfter, formatClock, remainingSeconds, selfScore, validOfficialSource } from './model'

describe('chronométrage des épreuves', () => {
  const now = Date.parse('2026-12-01T10:00:00Z')

  it('conserve le même temps de fin après fermeture de la page', () => {
    const deadline = deadlineAfter(240, now)
    expect(remainingSeconds(deadline, now)).toBe(14_400)
    expect(remainingSeconds(deadline, now + 60_000)).toBe(14_340)
    expect(remainingSeconds(deadline, now + 86400_000)).toBe(0)
    expect(formatClock(14_400)).toBe('4:00:00')
    expect(formatClock(720)).toBe('12:00')
  })
})

describe('autoévaluation orale', () => {
  it('exige les quatre critères et leurs bornes', () => {
    expect(selfScore({ lecture: 1, explication: 5 })).toBeUndefined()
    expect(selfScore({ lecture: 3, explication: 5, grammaire: 1, entretien: 7 })).toBeUndefined()
    expect(selfScore({ lecture: 0, explication: 5, grammaire: 1, entretien: 7 })).toBe(13)
  })
})

describe('origine des sujets', () => {
  it('vérifie HTTPS et le domaine officiel complet', () => {
    expect(validOfficialSource('https://eduscol.education.fr/3067')).toBe(true)
    expect(validOfficialSource('https://www.education.gouv.fr/annales')).toBe(true)
    expect(validOfficialSource('https://education.gouv.fr.example.org/annales')).toBe(false)
    expect(validOfficialSource('https://education.gouv.fr@example.org/annales')).toBe(false)
    expect(validOfficialSource('http://www.education.gouv.fr/annales')).toBe(false)
  })
})
