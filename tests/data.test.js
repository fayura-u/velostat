import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { filterDays, prepare, queryDays, summarize, toCSV, trends } from '../src/data.js'

const rows = prepare(JSON.parse(readFileSync(new URL('../public/data/rides.json', import.meta.url))))
const sum = (values) => values.reduce((acc, v) => acc + (v ?? 0), 0)

test('the snapshot covers both complete years and reconciles all hourly and daily counts', () => {
  assert.equal(rows.length, 731)
  let observations = 0
  for (const [index, row] of rows.entries()) {
    const expected = new Date(Date.UTC(2011, 0, 1 + index)).toISOString().slice(0, 10)
    assert.equal(row.date, expected)
    assert.equal(row.hours.length, 24)
    observations += row.hours.filter((v) => v !== null).length
    assert.equal(sum(row.hours), row.total)
  }
  assert.equal(observations, 17379)
  const s = summarize(rows)
  assert.equal(s.total, 3292679)
  assert.equal(s.registered, 2672662)
  assert.equal(s.casual, 620017)
  assert.equal(Math.round(s.average), 4504)
  assert.equal(s.peak.date, '2012-09-15')
  assert.equal(s.peak.total, 8714)
  assert.equal(s.peakHour, 17)
  assert.equal(s.hours[17], 336860)
})

for (const [year, count, total, weekends] of [
  ['all', 731, 3292679, 921834],
  ['2011', 365, 1243103, 356817],
  ['2012', 366, 2049576, 565017],
]) {
  test(`${year} weekday and weekend totals partition all days`, () => {
    const all = filterDays(rows, year, 'all')
    const satSun = filterDays(rows, year, 'weekend')
    const monFri = filterDays(rows, year, 'weekday')
    assert.equal(all.length, count)
    assert.equal(satSun.length + monFri.length, count)
    assert.equal(summarize(monFri).peakHour, 17)
    assert.equal(summarize(satSun).peakHour, 13)
    assert.equal(summarize(satSun).total, weekends)
    assert.equal(summarize(monFri).total, total - weekends)
    assert.equal(summarize(all).total, total)
    for (const sample of [all, monFri, satSun]) {
      const stats = summarize(sample)
      assert.equal(sum(stats.hours), stats.total)
      assert.equal(sum(stats.weekday.map((d) => d.total)), stats.total)
      assert.equal(sum(stats.monthly), stats.total)
      for (const freq of ['Daily', 'Monthly', 'Quarterly']) {
        const { series } = trends(sample, freq)
        assert.equal(sum(series.flatMap((s) => s.values)), stats.total)
      }
    }
  })
}

test('calendar comparisons preserve Feb 29 and align March across years', () => {
  const { labels, series } = trends(rows, 'Daily')
  assert.deepEqual(labels.slice(58, 61), ['Feb 28', 'Feb 29', 'Mar 1'])
  assert.equal(series[1].values[59], null)
  assert.equal(series[0].values[59], rows.find((r) => r.date === '2012-02-29').total)
  assert.equal(series[1].values[60], rows.find((r) => r.date === '2011-03-01').total)
  const monthly = trends(rows, 'Monthly').series
  assert.equal(monthly[0].values[8], 218573)
  assert.equal(monthly[1].values[0], 38189)
})

test('table searches match human and ISO dates, sorted without changing source order', () => {
  assert.equal(queryDays(rows, 'September 15', 'total', -1)[0].total, 8714)
  assert.equal(queryDays(rows, 'Sep 15', 'date', 1)[0].date, '2011-09-15')
  assert.equal(queryDays(rows, '2012-02-29', 'date', 1).length, 1)
  assert.equal(queryDays(rows, 'Monday', 'date', 1).length, 105)
  assert.equal(rows[0].date, '2011-01-01')
  assert.equal(queryDays(rows, '2025', 'date', 1).length, 0)
})

test('CSV contains all dates with unobserved hours left blank', () => {
  const csv = toCSV(rows).trim().split('\r\n')
  assert.equal(csv.length, 732)
  assert.equal(csv[0].split(',').length, 29)
  assert.equal(csv[2].split(',')[10], '')
  assert.equal(sum(csv.slice(1).map((line) => +line.split(',')[4])), 3292679)
})
