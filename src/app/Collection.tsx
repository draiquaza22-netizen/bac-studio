import { ArrowUpRight, Braces, FileText, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { KINDS } from '../model'
import { useStudio } from './StudioContext'

export function CollectionPage({ kind }: { kind: 'grammar' | 'methodology' }) {
  const { records } = useStudio()
  const items = records.filter((record) => record.kind === kind && !record.deletedAt)
  const sections =
    kind === 'methodology'
      ? [
          'Dissertation',
          'Commentaire',
          'Structure d’un paragraphe',
          'Connecteurs logiques',
          'Erreurs fréquentes',
        ]
      : ['Notions', 'Questions liées aux textes', 'Erreurs fréquentes']
  const Icon = kind === 'grammar' ? Braces : FileText
  return (
    <>
      <header className="page-heading heading-actions">
        <div>
          <h1>{KINDS[kind]}</h1>
          <p className="muted">
            {kind === 'grammar'
              ? 'Retrouvez vos règles, exemples et méthodes d’identification.'
              : 'Rassemblez les méthodes et les repères utiles pour vos épreuves.'}
          </p>
        </div>
        <Link className="button" to={`/bibliotheque/nouveau?type=${kind}`}>
          <Plus size={18} /> Nouvelle fiche
        </Link>
      </header>
      <div className="tag-row">
        {sections.map((section) => (
          <span className="tag" key={section}>
            {section}
          </span>
        ))}
      </div>
      <div className="panel collection-list">
        {items.length ? (
          items.map((record) => (
            <Link className="collection-row" to={`/bibliotheque/${record.id}`} key={record.id}>
              <Icon size={18} /> <span>{record.title}</span>
              <ArrowUpRight size={17} />
            </Link>
          ))
        ) : (
          <div className="empty-block">
            <span className="tile-icon">
              <Icon size={23} />
            </span>
            <h2>Vos fiches apparaîtront ici</h2>
            <p>Ajoutez une fiche manuellement ou importez un cours.</p>
            <Link className="button secondary" to="/importer">
              Importer un document
            </Link>
          </div>
        )}
      </div>
    </>
  )
}
