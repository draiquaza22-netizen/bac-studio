import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { repository } from '../data/repository'
import { type StudioRecord, type StudioData } from '../model'
import { StudioContext } from './StudioContext'

export function StudioView({ owner, children }: { owner: string; children: ReactNode }) {
  const repo = useMemo(() => repository(owner), [owner])
  const [records, setRecords] = useState<StudioRecord[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let active = true
    let generation = 0
    const refresh = () => {
      const request = ++generation
      void repo.list().then(
        (items) => {
          if (active && request === generation) {
            setRecords(items)
            setFailed(false)
          }
        },
        () => {
          if (active && request === generation) setFailed(true)
        },
      )
    }
    const unsubscribe = repo.subscribe(refresh)
    refresh()
    return () => {
      active = false
      unsubscribe()
    }
  }, [repo, retry])

  const value = useMemo<StudioData>(
    () => ({
      ...repo,
      owner,
      records: records ?? [],
    }),
    [repo, owner, records],
  )

  if (failed)
    return (
      <main className="app-feedback">
        <h1>Stockage local inaccessible</h1>
        <p>Vérifiez que le navigateur autorise le stockage de ce site.</p>
        <button className="button" onClick={() => setRetry((value) => value + 1)}>
          Réessayer
        </button>
      </main>
    )
  if (!records)
    return (
      <main className="app-feedback" role="status">
        Ouverture de votre espace…
      </main>
    )
  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>
}
