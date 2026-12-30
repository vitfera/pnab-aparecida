const $ = id => document.getElementById(id)
const formatNumber = new Intl.NumberFormat('pt-BR')
const formatPercent = new Intl.NumberFormat('pt-BR', { style: 'percent' })
const formatTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })
const formatDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'UTC' })
const dayMs = 86_400_000
const opportunityFilter = $('opportunity')
const period = $('period')
let dashboard
let periodChosen = false
let chartObserver

const states = { open: 'Aberto', closed: 'Encerrado', upcoming: 'Previsto', unknown: 'Sem período' }

function node(tag, className, text) {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (text != null) element.textContent = text
  return element
}

function setText(id, text) {
  $(id).textContent = text
}

function dateIndex(date) {
  return Date.parse(date + 'T00:00:00Z') / dayMs
}

function dateKey(day) {
  return new Date(day * dayMs).toISOString().slice(0, 10)
}

function shortDate(day) {
  const key = dateKey(day)
  return key.slice(8, 10) + '/' + key.slice(5, 7)
}

function drawTimeline(canvas, bins, tick, labels, selected) {
  const { clientWidth: width, clientHeight: height } = canvas
  const ctx = canvas.getContext('2d')
  if (!ctx || !width || !height) return null

  const density = window.devicePixelRatio || 1
  const pixelWidth = Math.round(width * density)
  const pixelHeight = Math.round(height * density)
  if (canvas.width !== pixelWidth) canvas.width = pixelWidth
  if (canvas.height !== pixelHeight) canvas.height = pixelHeight
  ctx.setTransform(density, 0, 0, density, 0, 0)
  ctx.clearRect(0, 0, width, height)

  const style = getComputedStyle(canvas)
  const ink = style.getPropertyValue('--muted')
  const grid = style.getPropertyValue('--line')
  ctx.font = '11px ' + style.fontFamily
  const left = Math.max(28, Math.ceil(ctx.measureText(formatNumber.format(4 * tick)).width) + 9)
  const right = width - 18
  const top = 10
  const bottom = height - 22
  const spacing = (right - left) / Math.max(1, bins.length - 1)
  const x = index => bins.length === 1 ? (left + right) / 2 : left + spacing * index
  const y = value => bottom - value / (4 * tick) * (bottom - top)

  ctx.fillStyle = ink
  ctx.strokeStyle = grid
  ctx.lineWidth = 1
  ctx.setLineDash([])
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (let i = 0; i <= 4; i++) {
    const row = y(tick * i)
    ctx.beginPath()
    ctx.moveTo(left, row)
    ctx.lineTo(right, row)
    ctx.stroke()
    ctx.fillText(formatNumber.format(tick * i), left - 6, row)
  }

  ctx.textAlign = 'center'
  for (const index of labels) ctx.fillText(shortDate(bins[index].day), x(index), bottom + 14)

  if (selected !== null) {
    ctx.strokeStyle = ink
    ctx.setLineDash([2, 4])
    ctx.beginPath()
    ctx.moveTo(x(selected), top)
    ctx.lineTo(x(selected), bottom)
    ctx.stroke()
  }

  ctx.lineWidth = 2.5
  ctx.lineJoin = 'round'
  for (const [key, color, dashes] of [
    ['submitted', '--timeline-submitted', []],
    ['drafts', '--timeline-drafts', [5, 4]]
  ]) {
    ctx.strokeStyle = ctx.fillStyle = style.getPropertyValue(color)
    ctx.setLineDash(dashes)
    ctx.beginPath()
    ctx.moveTo(x(0), y(bins[0][key]))
    for (let i = 1; i < bins.length; i++) ctx.lineTo(x(i), y(bins[i][key]))
    ctx.stroke()
    if (bins.length === 1 || selected !== null) {
      const index = selected ?? 0
      ctx.beginPath()
      ctx.arc(x(index), y(bins[index][key]), key === 'drafts' ? 2.5 : 4.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  return { left, spacing, x }
}

function timelineValues(bins) {
  const details = node('details', 'timeline-values')
  const table = node('table')
  const header = table.createTHead().insertRow()
  for (const label of ['Data', 'Enviadas', 'Em rascunho']) {
    const heading = node('th', '', label)
    heading.scope = 'col'
    header.append(heading)
  }

  const body = table.createTBody()
  for (const bin of bins) {
    const row = body.insertRow()
    const date = node('th', '', bin.label)
    date.scope = 'row'
    row.append(date)
    row.insertCell().textContent = formatNumber.format(bin.submitted)
    row.insertCell().textContent = formatNumber.format(bin.drafts)
  }

  details.append(node('summary', '', 'Ver valores do gráfico'), table)
  return details
}

function plotSeries(submitted, drafts) {
  const plot = $('plot')
  chartObserver?.disconnect()
  const dates = [...new Set([...Object.keys(submitted), ...Object.keys(drafts)])].sort()
  const all = period.value === 'all'
  const end = dateIndex(all && dates.length ? dates.at(-1) : dashboard.today)
  const start = all ? dateIndex(dates[0]) : end - Number(period.value) + 1
  const step = all && dates.length ? Math.ceil((end - start + 1) / 20) : 1
  const caption = 'Rascunhos atuais por data de criação e enviadas por data de envio.'
  setText('chart-caption', step > 1 ? caption + ' Intervalos de ' + step + ' dias.' : caption)

  const visibleDates = dates.filter(date => dateIndex(date) >= start && dateIndex(date) <= end)
  if (!visibleDates.length) {
    plot.replaceChildren(node('p', 'empty', 'Nenhuma inscrição com data registrada no período.'))
    return
  }

  const bins = Array.from({ length: Math.ceil((end - start + 1) / step) }, (_, index) => {
    const day = start + index * step
    const last = Math.min(day + step - 1, end)
    const label = day === last ? shortDate(day) : shortDate(day) + ' a ' + shortDate(last)
    return { day, label, submitted: 0, drafts: 0 }
  })
  for (const date of visibleDates) {
    const bin = bins[Math.floor((dateIndex(date) - start) / step)]
    bin.submitted += submitted[date] || 0
    bin.drafts += drafts[date] || 0
  }
  const peak = Math.max(...bins.map(bin => Math.max(bin.submitted, bin.drafts)))
  const basis = 10 ** Math.floor(Math.log10(peak / 4))
  const tick = Math.max(1, Math.ceil(peak / 4 / basis) * basis)
  const last = bins.length - 1
  const labels = new Set([0, Math.round(last / 3), Math.round(last * 2 / 3), last])

  const legend = node('ul', 'timeline-legend')
  legend.append(node('li', 'key-submitted', 'Enviadas'), node('li', 'key-drafts', 'Em rascunho'))
  const frame = node('div', 'timeline-frame')
  const canvas = node('canvas', 'line-chart')
  canvas.setAttribute('aria-hidden', 'true')
  const tooltip = node('div', 'timeline-tooltip')
  tooltip.setAttribute('aria-hidden', 'true')
  tooltip.hidden = true
  frame.append(canvas, tooltip)
  plot.replaceChildren(legend, frame, timelineValues(bins))

  let selected = null
  let layout
  function paint() {
    layout = drawTimeline(canvas, bins, tick, labels, selected)
    tooltip.hidden = selected === null || !layout
    if (tooltip.hidden) return
    const bin = bins[selected]
    setTimelineTooltip(bin)
    const edge = Math.max(0, frame.clientWidth - tooltip.offsetWidth)
    tooltip.style.left = Math.max(0, Math.min(edge, layout.x(selected) - tooltip.offsetWidth / 2)) + 'px'
  }
  function setTimelineTooltip(bin) {
    tooltip.replaceChildren(
      node('strong', '', bin.label),
      node('span', 'key-submitted', 'Enviadas: ' + formatNumber.format(bin.submitted)),
      node('span', 'key-drafts', 'Em rascunho: ' + formatNumber.format(bin.drafts))
    )
  }

  function selectPoint(event) {
    if (!layout) return
    const index = Math.round((event.offsetX - layout.left) / layout.spacing)
    const next = Math.max(0, Math.min(last, index))
    if (selected === next) return
    selected = next
    paint()
  }
  canvas.addEventListener('pointermove', selectPoint)
  canvas.addEventListener('pointerdown', selectPoint)
  canvas.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return
    selected = null
    paint()
  })
  chartObserver = new ResizeObserver(paint)
  chartObserver.observe(canvas)
  paint()
}

function renderCalls(opportunities) {
  const rows = $('call-rows')
  setText('call-count', opportunities.length === 1 ? '1 edital' : formatNumber.format(opportunities.length) + ' editais')
  if (!opportunities.length) {
    const cell = node('td', 'empty', 'Nenhum edital da PNAB encontrado. Confira os IDs em .env.local e as permissões no Mapas.')
    cell.colSpan = 7
    const row = node('tr')
    row.append(cell)
    rows.replaceChildren(row)
    return
  }

  rows.replaceChildren(...opportunities.map(opportunity => {
    const row = node('tr')
    const name = node('td')
    name.append(node('span', 'call-name', opportunity.name))
    if (opportunity.type) name.append(node('small', 'call-type', opportunity.type))
    const status = node('td')
    status.append(node('span', 'badge ' + opportunity.state, states[opportunity.state]))
    row.append(name, status)

    const deadline = opportunity.endsAt
      ? formatDate.format(new Date(opportunity.endsAt.slice(0, 10) + 'T00:00:00Z'))
      : '—'
    const vacancies = opportunity.vacancies == null ? '—' : formatNumber.format(opportunity.vacancies)
    for (const [label, value, className] of [
      ['Vagas', vacancies, 'numeric'],
      ['Iniciadas', formatNumber.format(opportunity.total), 'numeric'],
      ['Enviadas', formatNumber.format(opportunity.submitted), 'numeric'],
      ['Rascunhos', formatNumber.format(opportunity.drafts), 'numeric'],
      ['Encerramento', deadline, 'deadline']
    ]) {
      const cell = node('td', className, value)
      cell.dataset.label = label
      row.append(cell)
    }
    return row
  }))
}

function renderDashboard(choosePeriod = false) {
  if (!dashboard) return
  const opportunities = dashboard.opportunities.filter(item => !opportunityFilter.value || String(item.id) === opportunityFilter.value)
  const totals = { total: 0, submitted: 0, drafts: 0, open: 0 }
  const daily = {}
  const dailyDrafts = {}
  for (const item of opportunities) {
    totals.total += item.total
    totals.submitted += item.submitted
    totals.drafts += item.drafts
    totals.open += Number(item.state === 'open')
    for (const [date, count] of Object.entries(item.daily)) daily[date] = (daily[date] || 0) + count
    for (const [date, count] of Object.entries(item.dailyDrafts || {})) dailyDrafts[date] = (dailyDrafts[date] || 0) + count
  }
  for (const [id, value] of Object.entries(totals)) setText(id, formatNumber.format(value))
  setText('open-detail', 'De ' + formatNumber.format(opportunities.length) + (opportunities.length === 1 ? ' edital acompanhado' : ' editais acompanhados'))
  setText('legend-submitted', formatNumber.format(totals.submitted))
  setText('legend-drafts', formatNumber.format(totals.drafts))
  const share = totals.total ? totals.submitted / totals.total : 0
  setText('ratio', formatPercent.format(share))
  $('donut').style.setProperty('--share', (share * 100) + '%')
  $('donut').toggleAttribute('data-empty', totals.total === 0)

  if (choosePeriod && !periodChosen) {
    const end = dateIndex(dashboard.today)
    const dates = [...Object.keys(daily), ...Object.keys(dailyDrafts)]
    period.value = dates.length && !dates.some(date => dateIndex(date) >= end - 13 && dateIndex(date) <= end) ? 'all' : '14'
  }
  plotSeries(daily, dailyDrafts)
  renderCalls(opportunities)
}

function status(mode, label, detail) {
  $('connection').dataset.mode = mode
  setText('connection', label)
  setText('source-label', detail)
}

async function loadDashboard() {
  const refresh = $('refresh')
  const notice = $('notice')
  refresh.disabled = true
  notice.hidden = true
  if (!dashboard) status('loading', 'Carregando dados', 'Aguardando consulta')

  try {
    const response = await fetch('/api/dashboard', { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.message || 'Não foi possível carregar o painel.')

    dashboard = data
    const previous = opportunityFilter.value
    opportunityFilter.replaceChildren(
      new Option('Todos os editais', ''),
      ...data.opportunities.map(item => new Option(item.name, String(item.id)))
    )
    if (data.opportunities.some(item => String(item.id) === previous)) opportunityFilter.value = previous
    opportunityFilter.disabled = data.opportunities.length === 0
    period.disabled = data.opportunities.length === 0
    if (data.mode === 'demo') {
      status('demo', 'Dados de demonstração', 'Modo demonstração')
      setText('timestamp', 'Dados fictícios para visualizar o painel.')
    } else {
      status('live', 'Dados do Mapas', 'Conexão ativa')
      setText('timestamp', 'Atualizado em ' + formatTime.format(new Date(data.updatedAt)))
    }
    renderDashboard(true)
  } catch (error) {
    status('error', 'Falha de conexão', 'Consulta indisponível')
    notice.textContent = error instanceof TypeError
      ? 'O painel não conseguiu completar a consulta. Tente novamente.'
      : error.message
    if (dashboard) {
      notice.textContent += ' Exibindo os dados da última consulta.'
    } else {
      $('plot').replaceChildren(node('p', 'empty', 'Gráfico indisponível.'))
      const row = node('tr')
      const cell = node('td', 'empty', 'Editais indisponíveis.')
      cell.colSpan = 7
      row.append(cell)
      $('call-rows').replaceChildren(row)
    }
    notice.hidden = false
  } finally {
    refresh.disabled = false
  }
}

opportunityFilter.addEventListener('change', () => renderDashboard(true))
period.addEventListener('change', () => {
  periodChosen = true
  renderDashboard()
})
$('refresh').addEventListener('click', loadDashboard)

const links = document.querySelectorAll('.sidebar nav a')
function activeSection() {
  const hash = location.hash || '#visao-geral'
  for (const link of links) {
    if (link.hash === hash) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}
window.addEventListener('hashchange', activeSection)
activeSection()
loadDashboard()
