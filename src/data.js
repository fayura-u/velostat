/** Pure aggregations. All timestamps are local D.C. calendar dates, never instants. */
export const months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const dateNames = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})
const integer = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
export const number = (value) => integer.format(value)
export const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`
export const dateLabel = (row) => `${months[row.month]} ${row.day}, ${row.year}`
export const percentage = (value, total) => ((value * 100) / total).toFixed(1) + '%'

export function prepare(records) {
  return records.map((row) => {
    const [year, m, day] = row.date.split('-').map(Number)
    const date = new Date(Date.UTC(year, m - 1, day))
    const weekday = (date.getUTCDay() + 6) % 7
    const fullDate = dateNames.format(date)
    return { ...row, fullDate, total: row.registered + row.casual, year, month: m - 1, day, weekday }
  })
}

export function filterDays(rows, year, days) {
  return rows.filter(
    (row) =>
      (year === 'all' || row.year === Number(year)) &&
      (days === 'all' || (days === 'weekend' ? row.weekday >= 5 : row.weekday < 5)),
  )
}

export function summarize(rows) {
  const hours = Array(24).fill(0)
  const byDay = weekdays.map((label) => ({ label, total: 0, count: 0 }))
  const monthly = new Map()
  let registered = 0,
    casual = 0,
    peak = rows[0]
  for (const row of rows) {
    const month = row.date.slice(0, 7)
    monthly.set(month, (monthly.get(month) ?? 0) + row.total)
    registered += row.registered
    casual += row.casual
    if (row.total > peak.total) peak = row
    byDay[row.weekday].total += row.total
    byDay[row.weekday].count++
    row.hours.forEach((value, i) => {
      hours[i] += value ?? 0
    })
  }
  const total = registered + casual
  return {
    total,
    registered,
    casual,
    peak,
    count: rows.length,
    hours,
    average: total / rows.length,
    peakHour: hours.indexOf(Math.max(...hours)),
    weekday: byDay.filter((d) => d.count).map((d) => ({ ...d, average: d.total / d.count })),
    monthly: [...monthly.values()],
  }
}

export function trends(rows, frequency) {
  const years = [...new Set(rows.map((row) => row.year))].sort((a, b) => b - a)
  const keys = new Map()
  const totals = new Map(years.map((year) => [year, new Map()]))
  for (const row of rows) {
    // Use calendar days for comparisons so leap day never shifts March–December.
    const key =
      frequency === 'Daily'
        ? row.date.slice(5)
        : frequency === 'Quarterly'
          ? Math.floor(row.month / 3)
          : row.month
    keys.set(
      key,
      frequency === 'Daily'
        ? months[row.month] + ' ' + row.day
        : frequency === 'Quarterly'
          ? 'Q' + (key + 1)
          : months[key],
    )
    const series = totals.get(row.year)
    series.set(key, (series.get(key) ?? 0) + row.total)
  }
  const sorted = [...keys.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  return {
    labels: sorted.map((key) => keys.get(key)),
    series: years.map((year) => ({
      year,
      values: sorted.map((key) => totals.get(year).get(key) ?? null),
    })),
  }
}

export function queryDays(rows, search, sort, direction) {
  const term = search.trim().toLowerCase()
  const matching = rows.filter((row) =>
    `${row.date} ${weekdays[row.weekday]} ${dateLabel(row)} ${row.fullDate}`
      .toLowerCase()
      .includes(term),
  )
  return matching.sort(
    (a, b) => direction * (sort === 'date' ? a.date.localeCompare(b.date) : a[sort] - b[sort]),
  )
}

export function toCSV(rows) {
  const header = [
    'date',
    'weekday',
    'registered',
    'casual',
    'total',
    ...Array.from({ length: 24 }, (_, i) => 'hour_' + String(i).padStart(2, '0')),
  ]
  const data = rows.map((r) => [
    r.date,
    weekdays[r.weekday],
    r.registered,
    r.casual,
    r.total,
    ...r.hours,
  ])
  return [header, ...data].map((row) => row.join(',')).join('\r\n') + '\r\n'
}
