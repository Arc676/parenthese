import { execSync } from 'node:child_process'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function appVersion(env) {
  if (env.VITE_APP_VERSION) return env.VITE_APP_VERSION
  try {
    return execSync('git describe --tags --always', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev'
  } catch {
    return 'dev'
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // Dev seulement : un front local sur l'API de prod, ou un backend local dont Vite retire /api comme nginx
  const proxyTarget = env.VITE_DEV_PROXY_TARGET
  const stripApi = env.VITE_DEV_PROXY_STRIP_API === '1'
  const proxy = proxyTarget
    ? Object.fromEntries(['/api', '/trees', '/auth', '/health'].map((p) => [p, {
      target: proxyTarget,
      changeOrigin: true,
      ...(p === '/api' && stripApi ? { rewrite: (requestPath) => requestPath.replace(/^\/api/, '') } : {}),
    }]))
    : undefined

  return {
    plugins: [react(), tailwindcss()],
    define: { 'import.meta.env.VITE_APP_VERSION': JSON.stringify(appVersion(env)) },
    server: { proxy },
    // La famille ouvre souvent l'arbre sur un vieil iPad : Vite 8 relève sa cible par défaut
    build: { target: ['chrome107', 'edge107', 'firefox104', 'safari16'] },
    worker: { format: 'es' },
    test: {
      environment: 'node',
      include: ['src/**/*.test.{js,jsx}'],
    },
  }
})
