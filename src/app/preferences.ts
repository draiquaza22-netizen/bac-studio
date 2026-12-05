import { z } from 'zod'
import { DEFAULT_SETTINGS as defaults, SETTINGS_ID, type StudioRecord } from '../model'
import { DEFAULT_WEIGHTS } from '../features/review/engine'

const bounded = (min: number, max: number, fallback: number) =>
  z.number().int().min(min).max(max).catch(fallback)
const date = z.iso.date().or(z.literal(''))
const weights = z
  .object({
    urgency: bounded(0, 100, DEFAULT_WEIGHTS.urgency),
    mastery: bounded(0, 100, DEFAULT_WEIGHTS.mastery),
    errors: bounded(0, 100, DEFAULT_WEIGHTS.errors),
    exam: bounded(0, 100, DEFAULT_WEIGHTS.exam),
    novelty: bounded(0, 100, DEFAULT_WEIGHTS.novelty),
  })
  .catch(DEFAULT_WEIGHTS)

const schema = z.object({
  theme: z.enum(['auto', 'light', 'dark']).catch('auto'),
  largeText: z.boolean().catch(defaults.largeText),
  name: z.string().max(70).catch(defaults.name),
  year: z.string().min(1).max(25).catch(defaults.year),
  minutes: bounded(10, 20, defaults.minutes)
    .refine((value) => [10, 15, 20].includes(value))
    .catch(defaults.minutes),
  writtenDate: date.catch(defaults.writtenDate),
  oralDate: date.catch(defaults.oralDate),
  writtenGoal: z.string().max(15).catch(defaults.writtenGoal),
  oralGoal: z.string().max(15).catch(defaults.oralGoal),
  writtenMinutes: bounded(1, 360, defaults.writtenMinutes),
  preparationMinutes: bounded(1, 90, defaults.preparationMinutes),
  oralMinutes: bounded(2, 90, defaults.oralMinutes),
  firstOralMinutes: bounded(1, 89, defaults.firstOralMinutes),
  writtenCoefficient: bounded(1, 30, defaults.writtenCoefficient),
  oralCoefficient: bounded(1, 30, defaults.oralCoefficient),
  minimumTexts: bounded(1, 80, defaults.minimumTexts),
  days: z.array(z.number().int().min(0).max(6)).max(7).catch(defaults.days),
  reviewWeights: weights,
})

export type Preferences = z.infer<typeof schema>
export const settingsRecord = (records: StudioRecord[]) =>
  records.find(({ id, deletedAt }) => id === SETTINGS_ID && !deletedAt)
export function preferencesFrom(fields: Record<string, unknown> = {}) {
  const values = schema.parse(fields)
  return { ...values, firstOralMinutes: Math.min(values.firstOralMinutes, values.oralMinutes - 1) }
}
