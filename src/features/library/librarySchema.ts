export type FieldKind = 'text' | 'long' | 'date' | 'number' | 'url' | 'select' | 'rich'

export interface LibraryField {
  key: string
  label: string
  kind?: FieldKind
  options?: string[]
  hint?: string
  required?: boolean
}

export const publicationFields: LibraryField[] = [
  { key: 'publication', label: 'Date de publication' },
  {
    key: 'genre',
    label: 'Genre',
    kind: 'select',
    options: ['Théâtre', 'Poésie', 'Roman', 'Récit', 'Essai', 'Autre'],
  },
]

export const workFields: LibraryField[] = [
  ...publicationFields,
  { key: 'author', label: 'Auteur (texte libre)' },
  { key: 'path', label: 'Parcours associé' },
  { key: 'movement', label: 'Mouvement (texte libre)' },
  { key: 'cover', label: 'Adresse de la couverture', kind: 'url' },
  { key: 'historicalContext', label: 'Contexte historique', kind: 'long' },
  { key: 'publicationContext', label: 'Contexte de publication', kind: 'long' },
  { key: 'presentation', label: 'Présentation générale', kind: 'rich' },
  { key: 'summary', label: 'Résumé global', kind: 'long' },
  { key: 'sections', label: 'Résumé détaillé par partie', kind: 'long' },
  { key: 'themes', label: 'Thèmes' },
  { key: 'stakes', label: 'Enjeux', kind: 'long' },
  { key: 'style', label: 'Particularités stylistiques', kind: 'long' },
  { key: 'notes', label: 'Notes personnelles', kind: 'rich' },
]

export const authorFields: LibraryField[] = [
  { key: 'portrait', label: 'Adresse du portrait', kind: 'url' },
  { key: 'birth', label: 'Date de naissance' },
  { key: 'death', label: 'Date de décès' },
  { key: 'dates', label: 'Dates importantes', kind: 'long' },
  { key: 'mainWorks', label: 'Œuvres principales', kind: 'long' },
  { key: 'introduction', label: 'Informations utiles pour une introduction', kind: 'rich' },
  { key: 'notes', label: 'Notes complémentaires', kind: 'rich' },
]

export const movementFields: LibraryField[] = [
  { key: 'period', label: 'Période' },
  { key: 'startYear', label: 'Année de début', kind: 'number' },
  { key: 'endYear', label: 'Année de fin', kind: 'number' },
  { key: 'historicalContext', label: 'Contexte historique', kind: 'long' },
  { key: 'characteristics', label: 'Caractéristiques principales', kind: 'rich' },
  { key: 'principles', label: 'Principes esthétiques', kind: 'long' },
  { key: 'notes', label: 'Notes personnelles', kind: 'rich' },
]

export const characterFields: LibraryField[] = [
  { key: 'role', label: 'Rôle' },
  { key: 'presentation', label: 'Présentation', kind: 'rich' },
  { key: 'characteristics', label: 'Caractéristiques', kind: 'long' },
  { key: 'evolution', label: 'Évolution dans l’œuvre', kind: 'long' },
  { key: 'scenes', label: 'Scènes ou chapitres importants', kind: 'long' },
  { key: 'themes', label: 'Thèmes' },
]

export const cursiveFields: LibraryField[] = [
  ...publicationFields,
  { key: 'author', label: 'Auteur (texte libre)' },
  { key: 'summary', label: 'Résumé', kind: 'rich' },
  { key: 'characters', label: 'Personnages' },
  { key: 'themes', label: 'Thèmes principaux' },
  { key: 'passages', label: 'Passages importants', kind: 'long' },
  { key: 'opinion', label: 'Avis personnel', kind: 'rich' },
  { key: 'reasons', label: 'Raisons du choix', kind: 'long' },
  { key: 'comparisons', label: 'Comparaisons possibles', kind: 'long' },
  { key: 'oralQuestions', label: 'Questions potentielles à l’oral', kind: 'long' },
  { key: 'oralAnswers', label: 'Réponses personnelles', kind: 'long' },
  {
    key: 'selectedForOral',
    label: 'Œuvre choisie pour l’entretien',
    kind: 'select',
    options: ['Oui', 'Non'],
  },
]

export const grammarFields: LibraryField[] = [
  { key: 'category', label: 'Catégorie du programme' },
  { key: 'definition', label: 'Définition', kind: 'rich' },
  { key: 'rules', label: 'Règles', kind: 'rich' },
  { key: 'examples', label: 'Exemples', kind: 'long' },
  { key: 'method', label: 'Méthode d’identification', kind: 'long' },
  { key: 'errors', label: 'Erreurs fréquentes', kind: 'long' },
  { key: 'notes', label: 'Notes personnelles', kind: 'rich' },
]

export const deviceFields: LibraryField[] = [
  { key: 'category', label: 'Catégorie' },
  { key: 'definition', label: 'Définition', kind: 'rich' },
  { key: 'example', label: 'Exemple', kind: 'long' },
  { key: 'notes', label: 'Notes personnelles', kind: 'rich' },
]

export const argumentFields: LibraryField[] = [
  { key: 'argument', label: 'Formulation détaillée', kind: 'rich' },
  { key: 'themes', label: 'Thèmes' },
  { key: 'analysis', label: 'Analyses', kind: 'long' },
  { key: 'examples', label: 'Exemples', kind: 'long' },
  { key: 'topics', label: 'Sujets auxquels il peut répondre', kind: 'long' },
]

export const methodologyFields: LibraryField[] = [
  {
    key: 'category',
    label: 'Catégorie',
    kind: 'select',
    options: [
      'Méthode de dissertation',
      'Méthode de commentaire',
      'Structure d’un paragraphe',
      'Connecteurs logiques',
      'Erreurs fréquentes à éviter',
    ],
  },
  { key: 'method', label: 'Fiche de méthode', kind: 'rich' },
]

export const documentFields: LibraryField[] = [
  { key: 'source', label: 'Référence du document' },
  { key: 'documentText', label: 'Texte source', kind: 'long' },
  { key: 'sourceUrl', label: 'Lien vers le document', kind: 'url' },
  { key: 'notes', label: 'Notes personnelles', kind: 'rich' },
]
