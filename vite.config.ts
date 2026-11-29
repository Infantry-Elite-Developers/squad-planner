import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { defineConfig } from 'vite'

const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  define: {
    __BUILD__: JSON.stringify(
      command === 'build'
        ? {
            n: git('rev-list --count HEAD'),
            sha: git('rev-parse --short HEAD'),
            date: git('log -1 --format=%cd --date=format:%d.%m.%Y'),
          }
        : { n: '', sha: '', date: '' },
    ),
  },
  server: { proxy: { '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8787', changeOrigin: false, ws: true } } },
}))
