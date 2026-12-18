/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

function commit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'dev'
  }
}

const BUILD_COMMIT = commit()
const BUILD_TIME = new Date().toISOString()
const BUILD_ID = `${BUILD_COMMIT}-${BUILD_TIME}`

/**
 * Makes the installed app work offline and update itself: writes sw.js with
 * every built file to precache (except the big physics engine, cached on first use), and version.json that open copies poll to
 * notice a new deploy.
 */
function offline(): Plugin {
  return {
    name: 'hdbp-offline',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', ...Object.keys(bundle)]
      const sw = readFileSync('sw-template.js', 'utf8')
        .replace('__VERSION__', BUILD_ID)
        .replace('__FILES__', JSON.stringify(files.filter((f) => !f.endsWith('.map') && !/(^|\/)rapier-/.test(f))))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: sw })
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID, commit: BUILD_COMMIT, time: BUILD_TIME }) })
    },
  }
}

// Relative base so the build works at https://<user>.github.io/hdbplanner/
export default defineConfig({
  base: './',
  plugins: [react(), offline()],
  define: {
    __BUILD_COMMIT__: JSON.stringify(BUILD_COMMIT),
    __BUILD_TIME__: JSON.stringify(BUILD_TIME),
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['fake-indexeddb/auto'],
  },
})
