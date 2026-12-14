import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { defineConfig, type Plugin } from 'vite'

const git = (args: string) => {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

const branch = () => {
  const name = git('rev-parse --abbrev-ref HEAD')
  return name === 'HEAD' ? git('rev-parse --short HEAD') : name
}

const version = (): Plugin => ({
  name: 'version',
  apply: 'build',
  generateBundle() {
    this.emitFile({
      type: 'asset',
      fileName: 'version.json',
      source: JSON.stringify({ sha: git('rev-parse --short HEAD') }),
    })
  },
})

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react(), version()],
  define: {
    __BUILD__: JSON.stringify(
      command === 'build'
        ? {
            n: git('rev-list --count HEAD'),
            sha: git('rev-parse --short HEAD'),
            date: git('log -1 --format=%cd --date=format:%d.%m.%Y'),
          }
        : { n: '', sha: '', date: '', branch: branch() },
    ),
  },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'leaflet', test: /node_modules[\\/](leaflet|react-leaflet|@react-leaflet)[\\/]/ },
            { name: 'data', test: /[\\/]src[\\/]data[\\/](units|layers|borders|sizes)\.json/ },
          ],
        },
      },
    },
  },
  server: { proxy: { '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8787', changeOrigin: false, ws: true } } },
}))
