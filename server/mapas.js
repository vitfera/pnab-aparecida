import { createHmac } from 'node:crypto'
import { demoDashboard } from './demo.js'
import { buildDashboard } from './metrics.js'

export class DashboardError extends Error {
  constructor(code, message, cause) {
    super(message, { cause })
    this.code = code
  }
}

function readConfig(env) {
  const [baseUrl, publicKey, privateKey] = [
    env.MAPAS_BASE_URL, env.MAPAS_PUBLIC_KEY, env.MAPAS_PRIVATE_KEY
  ].map(value => value?.trim() || '')
  const list = env.MAPAS_OPPORTUNITY_IDS?.trim()
  const ids = list ? list.split(',').map(id => id.trim()) : []
  if (!baseUrl && !publicKey && !privateKey && !list) return null
  if (!baseUrl || !publicKey || !privateKey) {
    throw new DashboardError('configuration', 'Preencha a URL e as chaves pública e privada em .env.local e reinicie o painel.')
  }
  let url
  try {
    url = new URL(baseUrl)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('URL base inválida')
    }
  } catch (cause) {
    throw new DashboardError('configuration', 'Informe em MAPAS_BASE_URL a URL da instalação com http:// ou https://.', cause)
  }
  if (ids.some(id => !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))) {
    throw new DashboardError('configuration', 'Informe IDs numéricos separados por vírgulas em MAPAS_OPPORTUNITY_IDS.')
  }
  url.pathname = url.pathname.replace(/\/+$/, '') + '/'
  return { url, publicKey, privateKey, ids: new Set(ids.map(Number)) }
}

function authorization({ publicKey, privateKey }) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const header = encode({ typ: 'JWT', alg: 'HS256' })
  const payload = encode({ tm: (Date.now() / 1000).toFixed(4), pk: publicKey })
  const message = header + '.' + payload
  return message + '.' + createHmac('sha256', privateKey).update(message).digest('base64url')
}

async function collection(config, path, params) {
  const limit = 200
  const rows = []
  const url = new URL(path, config.url)
  url.search = new URLSearchParams({ ...params, '@limit': String(limit) })
  for (let page = 1; ; page++) {
    url.searchParams.set('@page', String(page))
    let response
    try {
      response = await fetch(url, {
        headers: {
          Authorization: authorization(config),
          'MapasSDK-REQUEST': 'true',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest'
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000)
      })
    } catch (cause) {
      throw new DashboardError('connection', 'O Mapas Culturais não respondeu. Confira a URL e tente novamente.', cause)
    }

    const contentType = response.headers.get('Content-Type') || ''
    if (!response.ok) {
      if (response.status === 500 && /^application\/json\b/i.test(contentType)) {
        const error = await response.json().catch(() => null)
        if (typeof error?.message === 'string' && /userMustChangePassword\(\).*MultipleLocalAuth\//i.test(error.message)) {
          throw new DashboardError('auth-provider', 'O plugin MultipleLocalAuth do Mapas precisa da correção de compatibilidade com JWT.')
        }
      } else {
        await response.body?.cancel()
      }
      if ([401, 403].includes(response.status)) {
        throw new DashboardError('authorization', 'Confira as chaves de Meus Apps e a permissão de gestão dos editais no Mapas.')
      }
      throw new DashboardError('upstream', 'O Mapas retornou HTTP ' + response.status + '. Confira a URL da instalação.')
    }

    if (/^text\/html\b/i.test(contentType)) {
      await response.body?.cancel()
      throw new DashboardError('upstream-html', 'A consulta autenticada ao Mapas retornou uma página HTML. Confira os logs da instalação do Mapas Culturais.')
    }

    let batch, pages
    try {
      batch = await response.json()
      if (!Array.isArray(batch)) throw new Error('Coleção inválida')
      const metadata = response.headers.get('API-Metadata')
      const reported = metadata ? JSON.parse(metadata)?.numPages : null
      pages = reported == null ? null : Number(reported)
      if (pages !== null && (!Number.isSafeInteger(pages) || pages < 0)) throw new Error('Paginação inválida')
    } catch (cause) {
      throw new DashboardError('upstream', 'A resposta do Mapas não veio no formato esperado. Confira a URL da instalação.', cause)
    }

    rows.push(...batch)
    if (pages !== null ? page >= pages : batch.length < limit) return rows
    if (!batch.length) {
      throw new DashboardError('upstream', 'O Mapas retornou uma página vazia antes do fim da consulta. Tente novamente.')
    }
  }
}

function isPnab(name) {
  return /\bPNAB\b|pol[ií]tica nacional (?:aldir blanc|de fomento [àa] cultura)/iu.test(name ?? '')
}

export async function getDashboard(env = process.env) {
  const config = readConfig(env)
  if (!config) return demoDashboard(new Date())

  const records = await collection(config, 'api/opportunity/find', {
    '@select': 'id,name,vacancies,registrationFrom,registrationTo,parent.{id}',
    '@permissions': '@control',
    '@order': 'id DESC',
    status: 'EQ(1)',
    ...(config.ids.size ? { id: 'IN(' + [...config.ids].join(',') + ')' } : {})
  })
  const opportunities = []
  const seen = new Set()
  for (const record of records) {
    const id = Number(record.id)
    if (!Number.isSafeInteger(id) || id <= 0 || record.parent?.id || seen.has(id)) continue
    if (config.ids.size ? !config.ids.has(id) : !isPnab(record.name)) continue
    seen.add(id)
    opportunities.push({ ...record, id })
  }
  if (config.ids.size && seen.size < config.ids.size) {
    const missing = [...config.ids].filter(id => !seen.has(id))
    throw new DashboardError('authorization', 'Os IDs ' + missing.join(', ') + ' precisam apontar para editais publicados que a conta do App gerencia.')
  }

  const registrations = new Map()
  for (let index = 0; index < opportunities.length; index += 4) {
    await Promise.all(opportunities.slice(index, index + 4).map(async ({ id }) => {
      const rows = await collection(config, 'api/opportunity/findRegistrations', {
        '@opportunity': String(id),
        '@select': 'id,status,createTimestamp,sentTimestamp',
        '@order': 'id ASC',
        status: 'GTE(0)'
      })
      registrations.set(id, rows)
    }))
  }
  return buildDashboard(opportunities, registrations, new Date(), 'live')
}
