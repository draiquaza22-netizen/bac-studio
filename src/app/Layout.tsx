import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Activity,
  BookOpen,
  Braces,
  CalendarDays,
  ChevronDown,
  ChevronsUpDown,
  CircleAlert,
  CloudCheck,
  CloudOff,
  Command,
  FileText,
  House,
  Layers,
  LibraryBig,
  Menu,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react'
import { KINDS, normalized, SETTINGS_ID } from '../model'
import { useSettings, useStudio } from './StudioContext'
import { Onboarding } from './Onboarding'
import { RouteBoundary } from './RouteBoundary'
import { startSync, type SyncStatus } from '../data/sync'
import { applyTheme } from './theme'

export interface Account {
  id: string
  email: string
}

const groups = [
  {
    title: 'Espace de travail',
    links: [
      { to: '/', label: 'Accueil', icon: House },
      { to: '/bibliotheque', label: 'Bibliothèque', icon: LibraryBig },
      { to: '/revisions', label: 'Révisions', icon: Layers },
    ],
  },
  {
    title: 'Préparation au bac',
    links: [
      { to: '/ecrit', label: 'Préparation de l’écrit', icon: PenLine },
      { to: '/oral', label: 'Préparation de l’oral', icon: Mic },
      { to: '/grammaire', label: 'Grammaire', icon: Braces },
      { to: '/methodologie', label: 'Méthodologie', icon: FileText },
    ],
  },
  {
    title: 'Organisation',
    links: [
      { to: '/calendrier', label: 'Calendrier', icon: CalendarDays },
      { to: '/statistiques', label: 'Statistiques', icon: Activity },
      { to: '/parametres', label: 'Paramètres', icon: Settings },
    ],
  },
]

const statusLabels = {
  local: 'Enregistré sur cet appareil',
  offline: 'Hors connexion',
  syncing: 'Synchronisation…',
  synced: 'Synchronisé',
  error: 'Erreur de synchronisation',
  conflict: 'Conflit à résoudre',
}

export function Dialog({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      className="studio-dialog"
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.currentTarget === event.target) onClose()
      }}
    >
      <div className="dialog-inside">
        <div className="dialog-title">
          <h2>{label}</h2>
          <button aria-label="Fermer" className="icon-button" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Layout({ account }: { account: Account | null }) {
  const { records } = useStudio()
  const accountId = account?.id
  const preferences = useSettings()
  const location = useLocation()
  const [sidebar, setSidebar] = useState(false)
  const [menu, setMenu] = useState(false)
  const [search, setSearch] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('')
  const [status, setStatus] = useState<SyncStatus>({ state: 'local', conflicts: 0 })
  const title =
    groups
      .flatMap((group) => group.links)
      .find((link) =>
        link.to === '/' ? location.pathname === '/' : location.pathname.startsWith(link.to),
      )?.label ??
    ({
      '/importer': 'Importer',
      '/sauvegardes': 'Sauvegardes',
      '/connaissances': 'Connaissances reliées',
      '/cartes-mentales': 'Cartes mentales',
    }[location.pathname] ||
      'Espace de travail')
  const name = preferences.name.trim() || (account ? 'Mon compte' : 'Espace personnel')
  const StatusIcon =
    status.state === 'error' || status.state === 'conflict'
      ? CircleAlert
      : status.state === 'offline' || status.state === 'local'
        ? CloudOff
        : CloudCheck
  const allowed = records.filter(
    (record) =>
      !record.deletedAt &&
      !['settings', 'review', 'session', 'exercise', 'event', 'writing', 'oral'].includes(record.kind),
  )
  const term = normalized(query.trim())
  const results = term
    ? allowed
        .filter(
          (record) =>
            (!filter || filter === record.kind) &&
            normalized([record.title, record.body, JSON.stringify(record.fields)].join(' ')).includes(
              term,
            ),
        )
        .slice(0, 30)
    : []

  useLayoutEffect(() => {
    const updateTheme = () => applyTheme(preferences.theme)
    updateTheme()
    if (preferences.theme !== 'auto') return

    const systemTheme = window.matchMedia('(prefers-color-scheme: dark)')
    systemTheme.addEventListener('change', updateTheme)
    return () => systemTheme.removeEventListener('change', updateTheme)
  }, [preferences.theme])

  useLayoutEffect(() => {
    document.documentElement.dataset.text = preferences.largeText ? 'large' : 'usual'
  }, [preferences.largeText])

  useEffect(() => {
    if (accountId) return startSync(accountId, setStatus)
    const update = () => setStatus({ state: navigator.onLine ? 'local' : 'offline', conflicts: 0 })
    update()
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [accountId])

  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearch(true)
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [])

  useEffect(() => {
    if (!location.hash) window.scrollTo({ top: 0 })
  }, [location.pathname, location.hash])

  return (
    <div className={`studio-shell ${sidebar ? 'sidebar-compact' : ''}`}>
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <aside className="sidebar" aria-label="Navigation principale">
        <div className="sidebar-top">
          <Link to="/" className="brand">
            <span className="brand-mark">
              <BookOpen size={22} strokeWidth={2} />
            </span>
            <span className="brand-copy">
              Bac Studio<small>BAC DE FRANÇAIS</small>
            </span>
          </Link>
          <button
            className="icon-button sidebar-toggle"
            aria-label={sidebar ? 'Déplier la navigation' : 'Réduire la navigation'}
            onClick={() => setSidebar(!sidebar)}
          >
            {sidebar ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>
        <nav className="side-nav">
          {groups.map((group) => (
            <div className="nav-group" key={group.title}>
              <p>{group.title}</p>
              {group.links.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === '/'} title={sidebar ? label : undefined}>
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <Link to="/parametres" className="profile-link">
            <span className="avatar">{name.slice(0, 1).toLocaleUpperCase('fr')}</span>
            <span className="profile-caption">
              <strong>{name}</strong>
              <small>{account ? 'Compte connecté' : 'Mode local'}</small>
            </span>
            <ChevronsUpDown size={15} />
          </Link>
        </div>
      </aside>
      <div className="studio-main">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="breadcrumb">
              <span>Mon espace</span>
              <ChevronDown size={13} />
              <strong>{title}</strong>
            </div>
            <Link className="mobile-brand brand" to="/">
              <span className="brand-mark">
                <BookOpen size={18} />
              </span>
              Bac Studio
            </Link>
            <div className="top-actions">
              <Link
                to="/parametres"
                className="sync-status"
                title={status.message ?? statusLabels[status.state]}
              >
                <StatusIcon size={16} />
                <span>{statusLabels[status.state]}</span>
              </Link>
              <button
                type="button"
                className="search-trigger"
                onClick={() => setSearch(true)}
                aria-label="Rechercher dans les fiches"
              >
                <Search size={17} />
                <span>Rechercher…</span>
                <kbd>
                  <Command size={12} /> K
                </kbd>
              </button>
              <Link className="button header-new" to="/bibliotheque/nouveau">
                <Plus size={17} />
                <span>Nouvelle fiche</span>
              </Link>
            </div>
          </div>
        </header>
        <main id="contenu" className="main-content">
          <RouteBoundary key={location.pathname}>
            <Suspense
              fallback={
                <div className="app-feedback" role="status">
                  Chargement…
                </div>
              }
            >
              <Outlet />
            </Suspense>
          </RouteBoundary>
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Navigation mobile">
        {groups[0].links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'}>
            <Icon size={21} />
            <span>{label}</span>
          </NavLink>
        ))}
        <NavLink to="/calendrier">
          <CalendarDays size={21} />
          <span>Calendrier</span>
        </NavLink>
        <button onClick={() => setMenu(true)}>
          <Menu size={21} />
          <span>Plus</span>
        </button>
      </nav>
      {accountId &&
        status.state === 'synced' &&
        status.hasProfile === false &&
        !records.some(({ id, deletedAt }) => id === SETTINGS_ID && !deletedAt) && (
          <Onboarding Dialog={Dialog} />
        )}
      <Dialog open={menu} onClose={() => setMenu(false)} label="Navigation">
        <nav className="dialog-nav">
          {groups
            .slice(1)
            .flatMap((group) => group.links)
            .map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} onClick={() => setMenu(false)}>
                <Icon size={19} />
                {label}
              </NavLink>
            ))}
        </nav>
      </Dialog>
      <Dialog open={search} onClose={() => setSearch(false)} label="Recherche globale">
        <div className="search-fields">
          <label className="sr-only" htmlFor="global-search">
            Chercher dans les fiches
          </label>
          <input
            id="global-search"
            type="search"
            autoFocus
            placeholder="Titre, citation, contenu…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <select
            aria-label="Type de fiche"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">Tous les types</option>
            {[...new Set(allowed.map((record) => record.kind))].map((kind) => (
              <option key={kind} value={kind}>
                {KINDS[kind]}
              </option>
            ))}
          </select>
        </div>
        <div className="search-results">
          {results.length ? (
            results.map((record) => (
              <Link key={record.id} to={`/bibliotheque/${record.id}`} onClick={() => setSearch(false)}>
                <strong>{record.title}</strong>
                <span>
                  {KINDS[record.kind]}
                  {record.body && ` · ${record.body.replace(/<[^>]*>/g, ' ').slice(0, 95)}`}
                </span>
              </Link>
            ))
          ) : (
            <p className="muted">
              {term
                ? 'Aucune fiche correspondante.'
                : 'Saisissez quelques mots pour retrouver vos fiches.'}
            </p>
          )}
        </div>
      </Dialog>
    </div>
  )
}
