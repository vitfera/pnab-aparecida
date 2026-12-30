const dashboardZone = 'America/Sao_Paulo'
const formatters = new Map()

function localTime(timestamp, timeZone = dashboardZone) {
  if (!formatters.has(timeZone)) {
    formatters.set(timeZone, new Intl.DateTimeFormat('sv-SE', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
    }))
  }
  return formatters.get(timeZone).format(timestamp)
}

function normalizeDate(value) {
  const input = typeof value === 'string' ? value : value?.date
  if (!input) return null

  const date = input.trim().replace('T', ' ').replace(/\.\d+/, '')
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date + ' 00:00:00'

  const parts = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})(Z|[+-]\d{2}:?\d{2})?$/.exec(date)
  if (!parts) return null

  const zone = value?.timezone
  const explicitOffset = parts[2] || (/^(UTC|GMT|Z)$/.test(zone) ? 'Z' : null)
    || (/^[+-]\d{2}:?\d{2}$/.test(zone) ? zone : null)
  if (explicitOffset) {
    const instant = new Date(parts[1].replace(' ', 'T') + explicitOffset)
    return Number.isNaN(+instant) ? null : localTime(instant)
  }
  if (zone && zone !== dashboardZone) {
    const utc = Date.parse(parts[1].replace(' ', 'T') + 'Z')
    if (!Number.isFinite(utc)) return null
    try {
      const displayed = localTime(utc, zone)
      const zoneOffset = Date.parse(displayed.replace(' ', 'T') + 'Z') - utc
      return localTime(utc - zoneOffset)
    } catch (error) {
      if (!(error instanceof RangeError)) throw error
    }
  }
  return parts[1]
}

function summarize(opportunity, registrations, now) {
  const rawVacancies = opportunity.vacancies
  const vacancies = typeof rawVacancies === 'string' && /^\d+$/.test(rawVacancies.trim())
    ? Number(rawVacancies)
    : rawVacancies
  const start = normalizeDate(opportunity.registrationFrom)
  const end = normalizeDate(opportunity.registrationTo)
  const today = localTime(now)
  const state = end && end < today ? 'closed'
    : !start && !end ? 'unknown'
      : start && start > today ? 'upcoming' : 'open'

  const statuses = {}
  const daily = {}
  const dailyDrafts = {}
  const seen = new Set()
  let drafts = 0
  let submitted = 0
  for (const record of registrations) {
    if (record.id == null || record.status == null || record.status === '') continue
    const id = String(record.id)
    const status = Number(record.status)
    if (!Number.isInteger(status) || status < 0 || seen.has(id)) continue
    seen.add(id)
    statuses[status] = (statuses[status] || 0) + 1
    const isDraft = status === 0
    if (isDraft) drafts++
    else submitted++

    const series = isDraft ? dailyDrafts : daily
    const date = normalizeDate(isDraft ? record.createTimestamp : record.sentTimestamp)?.slice(0, 10)
    if (date) series[date] = (series[date] || 0) + 1
  }

  return {
    id: opportunity.id,
    name: opportunity.name || 'Edital ' + opportunity.id,
    startsAt: start,
    endsAt: end,
    state,
    vacancies: Number.isSafeInteger(vacancies) && vacancies >= 0 ? vacancies : null,
    total: submitted + drafts,
    submitted,
    drafts,
    statuses,
    daily,
    dailyDrafts
  }
}

export function brasiliaDay(timestamp) {
  return localTime(timestamp).slice(0, 10)
}

export function buildDashboard(opportunities, registrations, now, mode) {
  return {
    mode,
    updatedAt: now.toISOString(),
    today: brasiliaDay(now),
    opportunities: opportunities.map(opportunity =>
      summarize(opportunity, registrations.get(opportunity.id) || [], now)
    )
  }
}
