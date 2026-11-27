import { defineConfig } from 'vite'
import type { Connect, Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'

const redirectToGame: Connect.NextHandleFunction = (request, response, next) => {
  if (request.url === '/xx' || request.url?.startsWith('/xx?')) {
    response.writeHead(308, { Location: '/xx/' + request.url.slice(3) })
    response.end()
    return
  }
  next()
}

const canonicalPath: Plugin = {
  name: 'canonical-game-path',
  configureServer(server) { server.middlewares.use(redirectToGame) },
  configurePreviewServer(server) { server.middlewares.use(redirectToGame) }
}

export default defineConfig({
  base: '/xx/',
  plugins: [vue(), canonicalPath],
  preview: { allowedHosts: true }
})
