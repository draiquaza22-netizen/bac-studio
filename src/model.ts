export const OBJECTS = [
  {
    id: 'theatre',
    label: 'Théâtre',
    period: 'Du XVIIe au XXIe siècle',
    title: 'Le théâtre du XVIIe au XXIe siècle',
    color: 'violet',
  },
  {
    id: 'poesie',
    label: 'Poésie',
    period: 'Du XIXe au XXIe siècle',
    title: 'La poésie du XIXe au XXIe siècle',
    color: 'amber',
  },
  {
    id: 'roman',
    label: 'Roman et récit',
    period: 'Du Moyen Âge au XXIe siècle',
    title: 'Le roman et le récit du Moyen Âge au XXIe siècle',
    color: 'blue',
  },
  {
    id: 'idees',
    label: 'Littérature d’idées',
    period: 'Du XVIe au XVIIIe siècle',
    title: 'La littérature d’idées du XVIe au XVIIIe siècle',
    color: 'green',
  },
] as const

export type ObjectId = (typeof OBJECTS)[number]['id']
export const KINDS = {
  work: 'Œuvre',
  author: 'Auteur',
  movement: 'Mouvement littéraire',
  character: 'Personnage',
  cursive: 'Lecture cursive',
  reading: 'Lecture linéaire',
  quote: 'Citation',
  argument: 'Argument',
  plan: 'Plan de dissertation',
  device: 'Procédé littéraire',
  grammar: 'Grammaire',
  methodology: 'Méthodologie',
  document: 'Document',
  theme: 'Thème',
  mindmap: 'Carte mentale',
  template: 'Modèle',
  topic: 'Sujet',
  copy: 'Copie scolaire',
  event: 'Échéance',
  writing: 'Composition',
  oral: 'Simulation orale',
  review: 'État de révision',
  session: 'Session',
  exercise: 'Exercice',
  settings: 'Paramètres',
} as const
export type Kind = keyof typeof KINDS

export interface RecordInput {
  id?: string
  kind: Kind
  title: string
  objectId?: ObjectId
  body?: string
  fields?: Record<string, unknown>
  links?: string[]
}
export interface StudioRecord extends RecordInput {
  id: string
  body: string
  fields: Record<string, unknown>
  links: string[]
  createdAt: string
  updatedAt: string
  deletedAt?: string
}
export interface SaveOptions {
  mergeFields?: boolean
}
export interface StudioData {
  owner: string
  records: StudioRecord[]
  save: (input: RecordInput, options?: SaveOptions) => Promise<StudioRecord>
  saveMany: (inputs: RecordInput[]) => Promise<StudioRecord[]>
  remove: (id: string) => Promise<void>
  restore: (id: string) => Promise<void>
  putFile: (id: string, file: Blob, name: string) => Promise<void>
  getFile: (id: string) => Promise<{ id: string; blob: Blob; name: string } | undefined>
  deleteFile: (id: string) => Promise<void>
}
export const SETTINGS_ID = '00000000-0000-4000-8000-000000000001'
export const DEFAULT_SETTINGS = {
  theme: 'auto',
  largeText: false,
  name: '',
  year: '2026–2027',
  minutes: 15,
  writtenDate: '2027-06-15',
  oralDate: '',
  writtenGoal: '16–18',
  oralGoal: '18–20',
  writtenMinutes: 240,
  preparationMinutes: 30,
  oralMinutes: 20,
  firstOralMinutes: 12,
  writtenCoefficient: 5,
  oralCoefficient: 5,
  minimumTexts: 16,
  days: [1, 3, 6],
}
export function normalized(value: string) {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('fr')
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
}
export function fieldText(record: StudioRecord, key: string) {
  const value = record.fields[key]
  return typeof value === 'string' ? value : ''
}
