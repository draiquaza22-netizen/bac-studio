import { createContext, useContext } from 'react'
import type { StudioData } from '../model'
import { preferencesFrom, settingsRecord } from './preferences'

export const StudioContext = createContext<StudioData | null>(null)

export function useStudio() {
  const studio = useContext(StudioContext)
  if (!studio) throw new Error('Espace de travail indisponible')
  return studio
}

export function useSettings() {
  const { records } = useStudio()
  return preferencesFrom(settingsRecord(records)?.fields)
}
