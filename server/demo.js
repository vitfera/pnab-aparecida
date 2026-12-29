import { brasiliaDay, buildDashboard } from './metrics.js'

export function demoDashboard(now) {
  const today = Date.parse(brasiliaDay(now) + 'T00:00:00Z')
  const day = offset => new Date(today + offset * 86_400_000).toISOString().slice(0, 10)
  const calls = [
    { id: 1, vacancies: 32, name: 'Fomento à Produção Cultural', category: 'Fomento cultural', counts: [9, 13, 10, 19, 15, 26, 31, 23, 38, 30, 39, 45, 37, 52], drafts: [7, 4, 6, 7, 3, 8, 6, 5, 6, 4, 6, 4, 8, 5], deadline: 8 },
    { id: 2, vacancies: 20, name: 'Prêmio Mestres da Cultura', category: 'Premiação', counts: [5, 8, 6, 11, 8, 13, 13, 13, 16, 19, 16, 23, 24, 25], drafts: [2, 1, 4, 2, 1, 5, 3, 2, 2, 4, 2, 3, 4, 3], deadline: 12 },
    { id: 3, vacancies: 16, name: 'Rede Municipal de Pontos de Cultura', category: 'Cultura Viva', counts: [3, 4, 4, 6, 9, 8, 12, 11, 13, 11, 14, 17, 16, 15], drafts: [1, 2, 2, 1, 0, 3, 2, 2, 3, 1, 2, 1, 3, 4], deadline: 19 },
    { id: 4, vacancies: 24, name: 'Circulação e Difusão Artística', category: 'Difusão cultural', counts: [10, 16, 14, 19, 20, 21, 23, 28, 0, 0, 0, 0, 0, 0], drafts: [4, 3, 6, 3, 4, 4, 5, 6], deadline: -6 }
  ]
  const opportunities = calls.map(call => ({
    id: call.id,
    name: call.name,
    vacancies: call.vacancies,
    registrationFrom: day(-24) + ' 08:00:00',
    registrationTo: day(call.deadline) + ' 23:59:00'
  }))
  const registrations = new Map(calls.map(call => {
    let id = 0
    const entries = call.counts.flatMap((count, index) => Array.from({ length: count }, () => {
      id++
      let status = 1
      if (call.deadline < 0) status = [10, 10, 1, 10, 3, 10, 8, 2][id % 8]
      return { id, status, sentTimestamp: day(index - 13) + ' 10:00:00' }
    }))
    const drafts = call.drafts.flatMap((count, index) => Array.from({ length: count }, () => ({
      id: ++id, status: 0, createTimestamp: day(index - 13) + ' 10:00:00'
    })))
    return [call.id, [...entries, ...drafts]]
  }))
  const data = buildDashboard(opportunities, registrations, now, 'demo')
  data.opportunities.forEach((opportunity, index) => { opportunity.type = calls[index].category })
  return data
}
