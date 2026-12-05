import { createClient, FunctionsHttpError } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

// Hosted clients use only the publishable key. Legacy JWT keys can otherwise
// accept a misconfigured service-role value and embed it in the browser bundle.
export const authConfigured = Boolean(url && key?.startsWith('sb_publishable_'))
export const supabase =
  authConfigured && url && key
    ? createClient(url, key, {
        auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
      })
    : null

export async function deleteAccount(password: string): Promise<void> {
  if (!supabase) throw new Error('Le service de compte est indisponible.')
  const { error } = await supabase.functions.invoke('delete-account', { body: { password } })
  if (!error) return
  if (error instanceof FunctionsHttpError) {
    if (error.context.status === 401) throw new Error('Reconnectez-vous pour supprimer votre compte.')
    if (error.context.status === 403) throw new Error('Le mot de passe n’a pas pu être vérifié.')
    if (error.context.status === 429)
      throw new Error('Trop de tentatives. Réessayez dans quelques minutes.')
  }
  throw new Error('La suppression du compte a échoué. Vos données locales sont toujours disponibles.')
}
