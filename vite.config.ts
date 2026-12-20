import {localAdmin} from './server/localAdmin.mjs'
import {defineConfig, loadEnv, type PreviewServer, type ViteDevServer} from 'vite'
import react from '@vitejs/plugin-react'
import {reports} from './server/reports.mjs'
import {startCollector} from './server/collector.mjs'

export default defineConfig(({mode}) => {
  function install(server: ViteDevServer | PreviewServer) {
    if (mode === 'demo') return
    // Only the Node process receives the database settings.
    const env = loadEnv(mode, process.cwd(), ['DATABASE_URL', 'AUTO_COLLECT', 'RESEND_API_KEY'])
    if (env.RESEND_API_KEY) process.env.RESEND_API_KEY = env.RESEND_API_KEY
    if (env.DATABASE_URL) process.env.DATABASE_URL = env.DATABASE_URL
    if (env.AUTO_COLLECT) process.env.AUTO_COLLECT = env.AUTO_COLLECT
    if(mode==='development' && 'ws' in server){
      const {LOCAL_ADMIN_HASH}=loadEnv(mode,process.cwd(),'LOCAL_ADMIN_HASH')
      server.middlewares.use(localAdmin(LOCAL_ADMIN_HASH))
    }
    server.middlewares.use(reports)
    startCollector(server.httpServer)
  }
  return {
    plugins: [react(), {name: 'operations', configureServer: install, configurePreviewServer: install}],
    resolve: {alias: {'./features': new URL(mode === 'demo' ? './src/demo.tsx' : './src/connected.tsx', import.meta.url).pathname}},
  }
})
