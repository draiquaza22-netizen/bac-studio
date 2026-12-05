import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Route, Routes, Link, useNavigate } from 'react-router-dom'
import { supabase } from '../data/supabase'
import { forgetRememberedOwner, getRememberedOwner, rememberOwner } from '../data/offline-identity'
import { StudioView } from './StudioView'
import { AuthPage } from './Auth'
import { Dashboard } from './Dashboard'
import { Layout, type Account } from './Layout'
import { SettingsPage } from './Settings'
import { CollectionPage } from './Collection'

const LibraryPage = lazy(() =>
  import('../features/library/LibraryPage').then((module) => ({ default: module.LibraryPage })),
)
const LibraryRecordPage = lazy(() =>
  import('../features/library/LibraryPage').then((module) => ({ default: module.LibraryRecordPage })),
)
const ReviewPage = lazy(() =>
  import('../features/review/ReviewPage').then((module) => ({ default: module.ReviewPage })),
)
const StatsPage = lazy(() =>
  import('../features/review/StatsPage').then((module) => ({ default: module.StatsPage })),
)
const WritingPage = lazy(() =>
  import('../features/exam/Writing').then((module) => ({ default: module.WritingPage })),
)
const OralPage = lazy(() =>
  import('../features/exam/Oral').then((module) => ({ default: module.OralPage })),
)
const CalendarPage = lazy(() =>
  import('../features/exam/Calendar').then((module) => ({ default: module.CalendarPage })),
)
const ImportPage = lazy(() =>
  import('../features/files/ImportPage').then((module) => ({ default: module.ImportPage })),
)
const MindMapPage = lazy(() =>
  import('../features/mindmap/MindMapPage').then((module) => ({ default: module.MindMapPage })),
)
const KnowledgePage = lazy(() =>
  import('../features/knowledge/KnowledgePage').then((module) => ({ default: module.KnowledgePage })),
)
const BackupPage = lazy(() =>
  import('../features/files/BackupPage').then((module) => ({ default: module.BackupPage })),
)

export function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)
  const [recovery, setRecovery] = useState(false)
  const [offlineOwner, setOfflineOwner] = useState(() =>
    supabase && !navigator.onLine ? getRememberedOwner() : null,
  )
  const navigate = useNavigate()

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      if (next) {
        rememberOwner(next.user.id)
        setOfflineOwner(null)
      } else if (event === 'SIGNED_OUT' || navigator.onLine) {
        forgetRememberedOwner()
        setOfflineOwner(null)
      } else {
        setOfflineOwner(getRememberedOwner())
      }
      setReady(true)
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
    })
    const refresh = () => {
      void supabase?.auth.getSession()
    }
    window.addEventListener('online', refresh)
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('online', refresh)
    }
  }, [])

  const account = useMemo<Account | null>(() => {
    if (session) return { id: session.user.id, email: session.user.email ?? '' }
    return offlineOwner ? { id: offlineOwner, email: '' } : null
  }, [session, offlineOwner])
  const complete = () => {
    setRecovery(false)
    navigate('/', { replace: true })
  }
  if (!ready)
    return (
      <main className="app-feedback" role="status">
        Ouverture de votre espace…
      </main>
    )
  if (recovery) return <AuthPage recovery complete={complete} />
  const owner = account?.id ?? 'local'

  return (
    <Routes>
      <Route path="/connexion" element={<AuthPage recovery={false} complete={complete} />} />
      <Route
        element={
          <StudioView key={owner} owner={owner}>
            <Layout account={account} />
          </StudioView>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="bibliotheque" element={<LibraryPage />} />
        <Route path="bibliotheque/nouveau" element={<LibraryRecordPage />} />
        <Route path="bibliotheque/:id" element={<LibraryRecordPage />} />
        <Route path="revisions" element={<ReviewPage />} />
        <Route path="ecrit" element={<WritingPage />} />
        <Route path="oral" element={<OralPage />} />
        <Route path="grammaire" element={<CollectionPage kind="grammar" />} />
        <Route path="methodologie" element={<CollectionPage kind="methodology" />} />
        <Route path="calendrier" element={<CalendarPage />} />
        <Route path="statistiques" element={<StatsPage />} />
        <Route path="parametres" element={<SettingsPage account={account} />} />
        <Route path="importer" element={<ImportPage />} />
        <Route path="cartes-mentales" element={<MindMapPage />} />
        <Route path="connaissances" element={<KnowledgePage />} />
        <Route path="sauvegardes" element={<BackupPage />} />
        <Route
          path="*"
          element={
            <Suspense>
              <section className="app-feedback">
                <h1>Page introuvable</h1>
                <Link className="button" to="/">
                  Retour à l’accueil
                </Link>
              </section>
            </Suspense>
          }
        />
      </Route>
    </Routes>
  )
}
