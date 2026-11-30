import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vite'

const deskPrototype: Plugin = {
  name: 'private-desk-prototype',
  apply: 'serve',
  configureServer(server) {
    if (process.env.UNICODD_PRIVATE_TESTS !== '1') return
    const root = resolve(server.config.root, 'private/testing/desk-019/content')
    server.middlewares.use('/__desk-019/content', async (request, response) => {
      const path = request.url?.match(/^\/((?:[\w-]+\/)*[\w-]+\.(json|txt))$/u)
      if (request.method !== 'GET' || !path) {
        response.writeHead(404).end()
        return
      }
      try {
        const body = await readFile(resolve(root, path[1]))
        response
          .writeHead(200, {
            'Content-Type': path[2] === 'json' ? 'application/json' : 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
          })
          .end(body)
      } catch {
        response.writeHead(404).end()
      }
    })
  },
}

export default defineConfig({
  plugins: [vue(), deskPrototype],
  server: {
    fs: {
      deny: [
        '.env',
        '.env.*',
        '*.{crt,pem,key,p12,pfx,cer,der}',
        '.npmrc',
        '.yarnrc.yml',
        '**/.git/**',
        '**/.codex-remote-attachments/**',
        '**/private/**',
        '**/tests/**',
      ],
    },
  },
})
