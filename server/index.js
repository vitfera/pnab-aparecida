import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { getDashboard, DashboardError } from './mapas.js'

const files = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/dashboard.css', ['dashboard.css', 'text/css; charset=utf-8']],
  ['/dashboard.js', ['dashboard.js', 'text/javascript; charset=utf-8']]
])

function send(res, status, type, body) {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'"
  })
  res.end(body)
}

const json = (res, status, body) => send(res, status, 'application/json; charset=utf-8', JSON.stringify(body))
let pending

const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0]
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return json(res, 405, { message: 'Método indisponível.' })
  }

  try {
    if (path === '/api/dashboard') {
      pending ??= getDashboard().finally(() => { pending = undefined })
      return json(res, 200, await pending)
    }

    const file = files.get(path)
    if (!file) return json(res, 404, { message: 'Página não encontrada.' })
    const [name, type] = file
    const content = await readFile(new URL('../public/' + name, import.meta.url))
    send(res, 200, type, content)
  } catch (error) {
    if (error instanceof DashboardError) {
      return json(res, error.code === 'configuration' ? 503 : 502, { code: error.code, message: error.message })
    }
    console.error(error)
    json(res, 500, { message: 'O painel não conseguiu carregar os dados. Tente novamente.' })
  }
})

const port = Number(process.env.PORT || 3021)
const host = process.env.HOST || '127.0.0.1'
server.listen(port, host, () => {
  const address = server.address()
  const listener = typeof address === 'string' ? 'pelo Passenger' : 'na porta ' + address.port
  console.log('PNAB Aparecida disponível ' + listener)
})
