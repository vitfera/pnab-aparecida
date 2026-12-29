const { lstatSync } = require('node:fs')
const { join } = require('node:path')
const { loadEnvFile } = require('node:process')

const envPath = join(__dirname, '.env.local')
const envFile = lstatSync(envPath, { throwIfNoEntry: false })
if (envFile) {
  if (!envFile.isFile() || (envFile.mode & 0o077) !== 0) {
    throw new Error('No cPanel, use um arquivo .env.local privado e aplique chmod 600.')
  }
  loadEnvFile(envPath)
}

const baseUrl = URL.parse(process.env.MAPAS_BASE_URL?.trim() || '')
if (!baseUrl || baseUrl.protocol !== 'https:' || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash) {
  throw new Error('Configure MAPAS_BASE_URL com a URL HTTPS da instalação do Mapas.')
}
if (!process.env.MAPAS_PUBLIC_KEY?.trim() || !process.env.MAPAS_PRIVATE_KEY?.trim()) {
  throw new Error('Configure MAPAS_PUBLIC_KEY e MAPAS_PRIVATE_KEY para iniciar o painel no cPanel.')
}

import('./server/index.js')
