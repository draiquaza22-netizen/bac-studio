import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { corsHeaders } from 'npm:@supabase/supabase-js@2.120.0/cors'

const baseOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
}

function result(status: number) {
  return new Response(null, { status, headers: { ...corsHeaders, 'Cache-Control': 'no-store' } })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return result(204)
  if (request.method !== 'POST') return result(405)
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return result(401)
  const url = Deno.env.get('SUPABASE_URL')
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY')
  const adminKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !publicKey || !adminKey) return result(503)

  // Keep the request small even when Content-Length is absent.
  const reader = request.body?.getReader()
  if (!reader) return result(400)
  const decoder = new TextDecoder()
  let json = ''
  let length = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    length += value.byteLength
    if (length > 4096) {
      await reader.cancel()
      return result(413)
    }
    json += decoder.decode(value, { stream: true })
  }
  json += decoder.decode()
  let password: unknown
  try {
    password = JSON.parse(json)?.password
  } catch {
    return result(400)
  }
  if (typeof password !== 'string' || password.length === 0 || password.length > 1024) return result(400)

  const publicClient = createClient(url, publicKey, baseOptions)
  const {
    data: { user },
    error: identityError,
  } = await publicClient.auth.getUser(authorization.slice(7))
  if (identityError || !user?.email) return result(401)

  // The account comes entirely from the verified JWT. The password authorizes
  // this destructive request and is neither stored nor returned.
  const { data, error } = await publicClient.auth.signInWithPassword({ email: user.email, password })
  if (error?.status === 429) return result(429)
  if (error || data.user?.id !== user.id) return result(403)
  const admin = createClient(url, adminKey, baseOptions)
  const { error: deletionError } = await admin.auth.admin.deleteUser(user.id)
  return result(deletionError ? 503 : 204)
})
