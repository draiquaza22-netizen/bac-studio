import { UUID } from './repository'

const project = import.meta.env.VITE_SUPABASE_URL?.trim() ?? ''
const storageKey = `bac-studio-offline-owner:${project}`

// This marker opens only the last account's already-cached browser data.
// It never authenticates a request or grants access to the server.
export function getRememberedOwner(): string | null {
  try {
    const saved = localStorage.getItem(storageKey)
    return saved && UUID.test(saved) ? saved : null
  } catch {
    return null
  }
}

export function rememberOwner(owner: string) {
  try {
    if (UUID.test(owner)) localStorage.setItem(storageKey, owner)
  } catch {
    // The browser may have disabled persistent storage.
  }
}

export function forgetRememberedOwner() {
  try {
    localStorage.removeItem(storageKey)
  } catch {
    // The browser may have disabled persistent storage.
  }
}
