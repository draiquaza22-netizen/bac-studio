import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const url = env.VITE_SUPABASE_URL?.trim()
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
  if (Boolean(url) !== Boolean(key) || (key && !key.startsWith('sb_publishable_'))) {
    throw new Error('Renseignez ensemble l’URL Supabase et une clé sb_publishable_.')
  }
  if (url && !/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)\/?$/i.test(url)) {
    throw new Error('Renseignez l’URL HTTPS du projet Supabase hébergé.')
  }
  return {
    build: { license: { fileName: 'licenses.md' } },

    plugins: [
      react(),
      {
        name: 'bac-studio-offline',
        apply: 'build',
        generateBundle(_options, bundle) {
          const staticFiles = readdirSync('public').filter((name) =>
            /\.(svg|webp|webmanifest)$/.test(name),
          )
          const paths = [
            ...Object.keys(bundle).filter(
              (name) => name !== 'index.html' && !/(?:^assets\/pdf[.-]|^licenses\.md$)/u.test(name),
            ),
            ...staticFiles,
          ]
          const digest = createHash('sha256').update('v3')
          for (const path of [...paths, 'index.html']) {
            const output = bundle[path]
            digest.update(
              output?.type === 'chunk'
                ? output.code
                : (output?.source ??
                    readFileSync(path === 'index.html' ? path : resolve('public', path))),
            )
          }
          const cache = 'bac-studio-' + digest.digest('hex').slice(0, 12)
          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: `
const CACHE = ${JSON.stringify(cache)}
// Cloudflare Pages redirects /index.html to /. Cache its canonical response.
const SHELL = '/'
const PATHS = [SHELL, ...${JSON.stringify(paths.map((path) => '/' + path))}]
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PATHS)))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('bac-studio-') && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(SHELL)).then(response => response || fetch(request)))
    return
  }
  const precached = PATHS.includes(url.pathname)
  if (!precached && !url.pathname.startsWith('/assets/')) return
  event.respondWith(caches.open(CACHE).then(async cache => {
    // Vite can vary static assets by Origin. Module requests supply an Origin
    // that the install request does not, even for the same immutable URL.
    const cached = await cache.match(request, { ignoreVary: precached })
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok && response.type === 'basic') await cache.put(request, response.clone())
    return response
  }))
})
`,
          })
        },
      },
    ],
  }
})
