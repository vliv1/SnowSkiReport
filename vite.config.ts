import {reports} from './server/reports.mjs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig(({ mode }) => ({
  plugins: [react(), {name:'operations',configureServer(server){server.middlewares.use(reports)},configurePreviewServer(server){server.middlewares.use(reports)}}],
  resolve: { alias: { './features': new URL(mode === 'demo' ? './src/demo.tsx' : './src/connected.tsx', import.meta.url).pathname } }
}))
