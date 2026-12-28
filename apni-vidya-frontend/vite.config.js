import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
const ocrFiles=['tesseract.js/dist/worker.min.js','tesseract.js-core/tesseract-core-lstm.wasm.js','@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz']
const assets=ocrFiles.map(p=>({fileName:'omr-ocr/'+p.split('/').pop(),path:fileURLToPath(new URL('./node_modules/'+p,import.meta.url))}))
const ocrAssets={
 name:'local-ocr',
 configureServer(server){
 for(const a of assets)server.middlewares.use('/'+a.fileName,(_req,res)=>{
 res.setHeader('Content-Type',a.fileName.endsWith('.js')?'application/javascript':'application/octet-stream')
 fs.createReadStream(a.path).pipe(res)
 })
 },
 generateBundle(){for(const a of assets)this.emitFile({type:'asset',fileName:a.fileName,source:fs.readFileSync(a.path)})}
}
export default defineConfig({
  plugins: [react(),ocrAssets],
  server: {
    // In dev mode (`npm run dev`) the frontend runs on its own port (5173)
    // and the backend on another (3000 by default). Requests to /api/* get
    // forwarded to the backend so the app works without a full merge build.
    // Not needed once you run merge_and_run.sh (single-port production mode).
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL || 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
