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

function plotSeries(daily) {
  const plot = $('plot')
  const dates = Object.keys(daily).sort()
  const end = dateIndex(period.value === 'all' && dates.length ? dates.at(-1) : dashboard.today)
  const start = period.value === 'all' && dates.length ? dateIndex(dates[0]) : end - Number(period.value) + 1
  const step = period.value === 'all' ? Math.max(1, Math.ceil((end - start + 1) / 20)) : 1
  setText('chart-caption', step > 1 ? 'Inscrições enviadas em intervalos de ' + step + ' dias' : 'Inscrições enviadas por dia')

  if (!dates.length || !dates.some(date => dateIndex(date) >= start && dateIndex(date) <= end)) {
    plot.replaceChildren(node('p', 'empty', 'Nenhum envio com data registrada no período.'))
    return
  }

  const bins = Array.from({ length: Math.floor((end - start) / step) + 1 }, (_, index) => ({
    day: start + index * step, count: 0
  }))
  for (const date of dates) {
    const index = Math.floor((dateIndex(date) - start) / step)
    if (bins[index]) bins[index].count += daily[date]
  }
  const peak = Math.max(...bins.map(bin => bin.count))
  const basis = 10 ** Math.floor(Math.log10(peak / 4))
  const tick = Math.max(1, Math.ceil(peak / 4 / basis) * basis)
  const scale = tick * 4
  const chart = node('div', 'bar-chart')
  chart.style.setProperty('--bins', bins.length)
  const vertical = node('div', 'axis-y')
  const bars = node('div', 'bar-grid')
  const horizontal = node('div', 'axis-x')
  vertical.setAttribute('aria-hidden', 'true')
  bars.setAttribute('role', 'list')
  horizontal.setAttribute('aria-hidden', 'true')

  for (let i = 4; i >= 0; i--) vertical.append(node('span', '', formatNumber.format(tick * i)))
  const tickLabels = new Set([0, Math.round((bins.length - 1) / 3), Math.round((bins.length - 1) * 2 / 3), bins.length - 1])
  bins.forEach(({ day, count }, index) => {
    const last = Math.min(day + step - 1, end)
    const datesLabel = day === last ? shortDate(day) : shortDate(day) + ' a ' + shortDate(last)
    const label = datesLabel + ' · ' + formatNumber.format(count) + (count === 1 ? ' envio' : ' envios')
    const bar = node('div', 'bar')
    bar.style.setProperty('--height', (count / scale * 100) + '%')
    bar.toggleAttribute('data-peak', count === peak)
    bar.title = label
    bar.setAttribute('role', 'listitem')
    bar.setAttribute('aria-label', label)
    bars.append(bar)
    const date = node('span')
    if (tickLabels.has(index)) date.append(node('b', '', shortDate(day)))
    horizontal.append(date)
  })
  chart.append(vertical, bars, horizontal)
  plot.replaceChildren(chart)
}

function renderCalls(opportunities) {
  const rows = $('call-rows')
  setText('call-count', opportunities.length === 1 ? '1 edital' : formatNumber.format(opportunities.length) + ' editais')
  if (!opportunities.length) {
    const cell = node('td', 'empty', 'Nenhum edital da PNAB encontrado. Confira os IDs em .env.local e as permissões no Mapas.')
    cell.colSpan = 6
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
    for (const [label, value, className] of [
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
  for (const item of opportunities) {
    totals.total += item.total
    totals.submitted += item.submitted
    totals.drafts += item.drafts
    totals.open += Number(item.state === 'open')
    for (const [date, count] of Object.entries(item.daily)) daily[date] = (daily[date] || 0) + count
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
    const dates = Object.keys(daily)
    period.value = dates.length && !dates.some(date => dateIndex(date) >= end - 13 && dateIndex(date) <= end) ? 'all' : '14'
  }
  plotSeries(daily)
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
      cell.colSpan = 6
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
