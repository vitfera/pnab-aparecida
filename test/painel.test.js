import { createHmac } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildDashboard } from '../server/metrics.js'
import { getDashboard } from '../server/mapas.js'

test('agrega envios pela data de envio e rascunhos pela data de criação em Brasília', () => {
  const data = buildDashboard([
    { id: 18, name: 'PNAB — Fomento', registrationTo: '2026-11-25 23:59:59' }
  ], new Map([[18, [
    { id: 1, status: 1, sentTimestamp: { date: '2026-11-25 01:20:00.000000', timezone: 'UTC' } },
    { id: 2, status: 10, createTimestamp: '2026-11-23 13:00:00', sentTimestamp: '2026-11-25 13:00:00' },
    { id: 3, status: 0, createTimestamp: { date: '2026-11-25 02:15:00', timezone: 'UTC' }, sentTimestamp: '2026-11-25 10:00:00' },
    { id: 5, status: 0 },
    { id: 4, status: -10 },
    { id: 2, status: 10 }
  ]]]), new Date('2026-11-26T01:00:00Z'), 'live')
  const [edital] = data.opportunities
  assert.equal(edital.state, 'open')
  assert.equal(edital.total, 4)
  assert.equal(edital.submitted, 2)
  assert.equal(edital.drafts, 2)
  assert.deepEqual(edital.daily, { '2026-11-24': 1, '2026-11-25': 1 })
  assert.deepEqual(edital.dailyDrafts, { '2026-11-24': 1 })
})

test('normaliza a quantidade de vagas sem confundir campo vazio com zero', () => {
  const values = [25, '40', 0, null, '', '   ', -1, 1.5, true, undefined]
  const opportunities = values.map((vacancies, index) => ({ id: index + 1, vacancies }))
  const data = buildDashboard(opportunities, new Map(), new Date('2026-11-25T12:00:00Z'), 'live')
  assert.deepEqual(data.opportunities.map(item => item.vacancies), [25, 40, 0, null, null, null, null, null, null, null])
})

test('usa JWT no servidor, lê páginas completas e consulta só editais raiz da PNAB', async (t) => {
  const registrationQueries = []
  const registrationFields = []
  const upstream = createServer((req, res) => {
    const url = new URL(req.url, 'http://local.test')
    const [header, payload, signature] = (req.headers.authorization || '').split('.')
    if (
      !payload || req.headers['mapassdk-request'] !== 'true' ||
      JSON.parse(Buffer.from(payload, 'base64url')).pk !== 'publica-de-teste' ||
      signature !== createHmac('sha256', 'privada-de-teste').update(header + '.' + payload).digest('base64url')
    ) {
      res.writeHead(401).end()
      return
    }

    const page = url.searchParams.get('@page')
    res.setHeader('Content-Type', 'application/json')
    if (url.pathname === '/instalacao/api/opportunity/find' && url.searchParams.get('@permissions') === '@control') {
      const hasVacancies = url.searchParams.get('@select').split(',').includes('vacancies')
      res.setHeader('API-Metadata', JSON.stringify({ numPages: 2 }))
      res.end(JSON.stringify(page === '1' ? [
        { id: 20, name: 'PNAB — Fomento', parent: null, ...(hasVacancies ? { vacancies: '12' } : {}) },
        { id: 21, name: 'PNAB — Avaliação', parent: { id: 20 } }
      ] : [{ id: 22, name: 'Festival de Inverno', parent: null }]))
    } else if (url.pathname === '/instalacao/api/opportunity/findRegistrations') {
      registrationQueries.push(url.searchParams.get('@opportunity'))
      registrationFields.push(url.searchParams.get('@select').split(','))
      res.setHeader('API-Metadata', JSON.stringify({ numPages: 2 }))
      res.end(JSON.stringify([{
        id: Number(page), status: page === '1' ? 1 : 0, email: 'privado@example.test',
        sentTimestamp: page === '1' ? '2026-11-23 10:00:00' : null,
        createTimestamp: '2026-11-22 10:00:00'
      }]))
    } else {
      res.writeHead(404).end()
    }
  })
  t.after(() => upstream.close())
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')
  const data = await getDashboard({
    MAPAS_BASE_URL: 'http://127.0.0.1:' + upstream.address().port + '/instalacao',
    MAPAS_PUBLIC_KEY: 'publica-de-teste',
    MAPAS_PRIVATE_KEY: 'privada-de-teste',
  })

  assert.deepEqual(registrationQueries, ['20', '20'])
  assert.ok(registrationFields.every(fields => fields.includes('createTimestamp') && fields.includes('sentTimestamp')))
  assert.equal(data.mode, 'live')
  assert.equal(data.opportunities.length, 1)
  assert.equal(data.opportunities[0].total, 2)
  assert.equal(data.opportunities[0].vacancies, 12)
  assert.deepEqual(data.opportunities[0].daily, { '2026-11-23': 1 })
  assert.deepEqual(data.opportunities[0].dailyDrafts, { '2026-11-22': 1 })
  assert.doesNotMatch(JSON.stringify(data), /privado@example|privada-de-teste/)
})

test('uma configuração incompleta é sinalizada sem cair em demonstração', async () => {
  await assert.rejects(getDashboard({ MAPAS_BASE_URL: 'https://mapas.example.test' }), { code: 'configuration' })
})

test('identifica quando a API autenticada devolve uma página HTML de erro', async (t) => {
  const upstream = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=UTF-8' })
    res.end('<!doctype html><h1>Erro 500</h1>')
  })
  t.after(() => upstream.close())
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')

  await assert.rejects(getDashboard({
    MAPAS_BASE_URL: 'http://127.0.0.1:' + upstream.address().port,
    MAPAS_PUBLIC_KEY: 'publica-de-teste',
    MAPAS_PRIVATE_KEY: 'privada-de-teste',
  }), { code: 'upstream-html', message: /consulta autenticada.*página HTML/i })
})

test('identifica a incompatibilidade do MultipleLocalAuth com requisições JWT', async (t) => {
  const upstream = createServer((req, res) => {
    if (req.headers['x-requested-with'] !== 'XMLHttpRequest') {
      res.writeHead(200, { 'Content-Type': 'text/html' }).end('<h1>Erro 500</h1>')
      return
    }
    res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({
      error: true,
      message: 'Call to undefined method MapasCulturais\\AuthProvider::userMustChangePassword() in /var/www/src/plugins/MultipleLocalAuth/Provider.php'
    }))
  })
  t.after(() => upstream.close())
  upstream.listen(0, '127.0.0.1')
  await once(upstream, 'listening')

  await assert.rejects(getDashboard({
    MAPAS_BASE_URL: 'http://127.0.0.1:' + upstream.address().port,
    MAPAS_PUBLIC_KEY: 'publica-de-teste',
    MAPAS_PRIVATE_KEY: 'privada-de-teste',
  }), { code: 'auth-provider', message: /MultipleLocalAuth.*JWT/ })
})
