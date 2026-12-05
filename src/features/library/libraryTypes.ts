import {
  BookCopy,
  BookOpen,
  Braces,
  Drama,
  Feather,
  FileText,
  GitBranch,
  MessageSquareQuote,
  NotebookPen,
  PanelsTopLeft,
  PenLine,
  ScrollText,
  Sparkles,
  Tags,
  UserRound,
  UsersRound,
} from 'lucide-react'
import { OBJECTS, type Kind, type ObjectId } from '../../model'
import {
  argumentFields,
  authorFields,
  characterFields,
  cursiveFields,
  deviceFields,
  documentFields,
  grammarFields,
  methodologyFields,
  movementFields,
  workFields,
  type LibraryField,
} from './librarySchema'

export const libraryTypes = {
  work: {
    icon: BookOpen,
    plural: 'Œuvres',
    hint: 'Contexte, résumé, parcours et fiches associées.',
    fields: workFields,
  },
  reading: {
    icon: ScrollText,
    plural: 'Lectures linéaires',
    hint: 'Extrait, mouvements et analyses du cours.',
  },
  quote: {
    icon: MessageSquareQuote,
    plural: 'Citations',
    hint: 'Rassemble plusieurs citations et rattache la fiche à une œuvre.',
  },
  author: {
    icon: UserRound,
    plural: 'Auteurs',
    hint: 'Repères biographiques et liens avec les œuvres.',
    fields: authorFields,
  },
  movement: {
    icon: Feather,
    plural: 'Mouvements littéraires',
    hint: 'Périodes, contexte et principes esthétiques.',
    fields: movementFields,
  },
  character: {
    icon: UsersRound,
    plural: 'Personnages',
    hint: 'Rôles, relations et évolution dans les œuvres.',
    fields: characterFields,
  },
  cursive: {
    icon: BookCopy,
    plural: 'Lectures cursives',
    hint: 'Résumé, avis personnel et préparation de l’entretien.',
    fields: cursiveFields,
  },
  device: {
    icon: Sparkles,
    plural: 'Procédés',
    hint: 'Définitions et exemples étudiés.',
    fields: deviceFields,
  },
  grammar: {
    icon: Braces,
    plural: 'Notions de grammaire',
    hint: 'Règles, exemples et méthodes d’identification.',
    fields: grammarFields,
  },
  argument: {
    icon: GitBranch,
    plural: 'Arguments',
    hint: 'Arguments de dissertation réutilisables.',
    fields: argumentFields,
  },
  plan: {
    icon: PenLine,
    plural: 'Plans de dissertation',
    hint: 'Sujets, problématiques et progression.',
    module: '/ecrit',
  },
  methodology: {
    icon: NotebookPen,
    plural: 'Fiches de méthodologie',
    hint: 'Méthodes de l’écrit et de l’oral.',
    fields: methodologyFields,
  },
  document: {
    icon: FileText,
    plural: 'Documents',
    hint: 'Sources et cours de référence.',
    fields: documentFields,
  },
  theme: { icon: Tags, plural: 'Thèmes', hint: 'Sujets et idées récurrents dans les œuvres.' },
  template: {
    icon: PanelsTopLeft,
    plural: 'Modèles',
    hint: 'Champs personnalisés pour organiser ses fiches.',
  },
  copy: {
    icon: FileText,
    plural: 'Copies scolaires',
    hint: 'Notes et corrections de tes devoirs.',
    module: '/ecrit',
  },
  topic: {
    icon: NotebookPen,
    plural: 'Sujets',
    hint: 'Annales et sujets d’entraînement.',
    module: '/ecrit',
  },
  mindmap: { icon: GitBranch, plural: 'Cartes mentales', hint: 'Notes et liens thématiques.' },
} satisfies Partial<
  Record<
    Kind,
    { icon: typeof BookOpen; plural: string; hint: string; fields?: LibraryField[]; module?: string }
  >
>

export type LibraryKind = keyof typeof libraryTypes
export const libraryKinds = Object.keys(libraryTypes) as LibraryKind[]
export const quickKinds: LibraryKind[] = [
  'work',
  'reading',
  'quote',
  'author',
  'movement',
  'character',
  'cursive',
  'document',
]
export const objectIcons = { theatre: Drama, poesie: Feather, roman: BookOpen, idees: NotebookPen }
export function getLibraryKind(value: string | null | undefined): LibraryKind | undefined {
  return libraryKinds.find((kind) => kind === value)
}
export function getObjectId(value: string | null | undefined): ObjectId | undefined {
  return OBJECTS.find((object) => object.id === value)?.id
}
export function getLibraryFields(kind: LibraryKind): LibraryField[] {
  const descriptor = libraryTypes[kind]
  return 'fields' in descriptor ? descriptor.fields : []
}
