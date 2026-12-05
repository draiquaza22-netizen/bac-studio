import { Component, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

export class RouteBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="app-feedback">
        <h1>Impossible d’ouvrir cette page</h1>
        <p>
          Vérifiez votre connexion, puis réessayez. Les données déjà enregistrées restent dans votre
          espace.
        </p>
        <div className="tag-row">
          <button className="button" onClick={() => window.location.reload()}>
            Recharger la page
          </button>
          <Link className="button secondary" onClick={() => this.setState({ failed: false })} to="/">
            Revenir à l’accueil
          </Link>
        </div>
      </section>
    )
  }
}
