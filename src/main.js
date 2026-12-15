import { animate, stagger } from 'animejs'
import {
  createIcons,
  LayoutGrid,
  Table2,
  Info,
  Download,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Bike,
  Trophy,
  Clock,
  Search,
  Maximize2,
  ArrowUpRight,
  X,
} from 'lucide'
import {
  prepare,
  filterDays,
  summarize,
  number,
  dateLabel,
  hourLabel,
  weekdays,
  queryDays,
  toCSV,
} from './data.js'
import { panels, chartMarkup, modelFor, renderChart, modelTable, reducedMotion } from './charts.js'

const $ = (selector) => document.querySelector(selector)
const $$ = (selector) => document.querySelectorAll(selector)
const icons = {
  LayoutGrid,
  Table2,
  Info,
  Download,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Bike,
  Trophy,
  Clock,
  Search,
  Maximize2,
  ArrowUpRight,
  X,
}
const loadIcons = (root) => createIcons({ icons, root, attrs: { 'aria-hidden': 'true' } })
const pageSize = 12
let data, filtered, summary, matches
let year = 'all'
let page = 0,
  sort = 'date',
  direction = -1
const isExplorer = () => location.hash === '#explorer'
const dayType = () => $('#days').value
const buttons = $$('[data-year]')
const detail = $('#detail')
let expandedChart

function intro() {
  if (reducedMotion.matches) return
  animate('.art img', { x: [65, 0], opacity: [0, 1], duration: 850, ease: 'out(4)' })
  animate('.identity > *', {
    y: [10, 0],
    opacity: [0, 1],
    delay: stagger(60),
    duration: 550,
    ease: 'out(3)',
  })
}

function sparkLine(values) {
  const max = Math.max(...values)
  const coords = values.map((v, i) => [1 + (94 * i) / (values.length - 1), 39 - (v / max) * 36])
  const path = 'M' + coords.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' L')
  return `<defs><linearGradient id="wash" x2="0" y2="1">
    <stop offset="0" stop-color="currentColor" stop-opacity=".25"/>
    <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
  </linearGradient></defs>
  <path d="${path} V42 H1Z" fill="url(#wash)"/>
  <path d="${path}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`
}

function sparkBars(values) {
  const max = Math.max(...values)
  const step = Math.min(14, 96 / values.length)
  return values
    .map((v, i) => {
      const height = Math.max(2, (v / max) * 38)
      const x = 96 - (values.length - i) * step
      return `<rect x="${x}" y="${40 - height}" width="${step * 0.7}" height="${height}"
      rx=".7" fill="currentColor" opacity="${v === max ? 1 : 0.35 + (v / max) * 0.35}"/>`
    })
    .join('')
}

function renderStats() {
  $('#total').textContent = number(summary.total)
  $('#average').textContent = number(summary.average)
  $('#peak').textContent = number(summary.peak.total)
  $('#peak-date').textContent = dateLabel(summary.peak)
  $('#peak-date').dateTime = summary.peak.date
  $('#hour').textContent = hourLabel(summary.peakHour)
  $('#trend-mini').innerHTML = sparkLine(summary.monthly)
  $('#day-mini').innerHTML = sparkBars(summary.weekday.map((d) => d.average))
  $('#hour-mini').innerHTML = sparkBars(summary.hours)
  if (!reducedMotion.matches) {
    animate('.reading strong', {
      y: [5, 0],
      opacity: [0.35, 1],
      duration: 380,
      delay: stagger(38),
      ease: 'out(3)',
    })
    animate('.reading svg', {
      clipPath: ['inset(0 100% 0 0)', 'inset(0 0% 0 0)'],
      duration: 650,
      ease: 'out(3)',
    })
  }
}

function draw(key, container = $('#panel-' + key)) {
  const model = modelFor(key, container.querySelector('select')?.value, filtered, summary)
  const chart = renderChart(container, key, model)
  if (container.id === 'large-chart') {
    $('#description').textContent = model.description
    $('.numbers').innerHTML = modelTable(model)
    expandedChart = chart
  }
}

function showDialog(dialog) {
  dialog.showModal()
  dialog.scrollTop = 0
  if (!reducedMotion.matches)
    animate(dialog, { y: [12, 0], opacity: [0, 1], duration: 250, ease: 'out(3)' })
}

function expand(key) {
  const container = $('#large-chart')
  container.className = 'panel ' + key
  container.innerHTML = chartMarkup(key, true)
  const select = container.querySelector('select')
  if (select) {
    select.value = $('#panel-' + key + ' select').value
    select.addEventListener('change', () => draw(key, container))
  }
  loadIcons(container)
  $('#detail-title').textContent = panels[key].title
  $('#detail-filters').textContent =
    (year === 'all' ? '2011–2012' : year) + '  /  ' + $('#days').selectedOptions[0].textContent
  detail.querySelector('details').open = false
  showDialog(detail)
  draw(key, container)
}

function initializePanels() {
  for (const key of Object.keys(panels)) {
    const container = document.createElement('section')
    container.className = 'panel ' + key
    container.id = 'panel-' + key
    container.innerHTML = chartMarkup(key)
    container.querySelector('select')?.addEventListener('change', () => draw(key))
    container.querySelector('.expand').addEventListener('click', () => expand(key))
    $('#charts').append(container)
  }
}

function renderTable() {
  matches = queryDays(filtered, $('#query').value, sort, direction)
  const start = page * pageSize
  const visible = matches.slice(start, start + pageSize)
  $('#matches').textContent = `${number(matches.length)} of ${number(filtered.length)} days`
  $('#records').innerHTML = visible
    .map(
      (row) => `<tr>
    <td><span>${weekdays[row.weekday]}</span> ${dateLabel(row)}</td>
    <td>${number(row.registered)}</td><td>${number(row.casual)}</td><td>${number(row.total)}</td>
  </tr>`,
    )
    .join('')
  for (const button of $$('[data-sort]')) {
    const active = button.dataset.sort === sort
    button.parentElement.setAttribute(
      'aria-sort',
      active ? (direction === 1 ? 'ascending' : 'descending') : 'none',
    )
  }
  $('#empty').hidden = matches.length > 0
  $('#export').disabled = !matches.length
  $('.pagination').hidden = !matches.length
  $('#page-count').textContent = `Page ${page + 1} of ${Math.ceil(matches.length / pageSize)}`
  $('#prev').disabled = page === 0
  $('#next').disabled = start + pageSize >= matches.length
}

function render() {
  if (!data) return
  if (summary && !reducedMotion.matches) {
    animate('.race-line', { x: ['0%', '390%'], duration: 620, ease: 'inOut(3)' })
  }
  filtered = filterDays(data, year, dayType())
  summary = summarize(filtered)
  $('#overview-panel').hidden = isExplorer()
  $('#explorer-panel').hidden = !isExplorer()
  $('#export').disabled = false
  $('#nav-overview').removeAttribute('aria-current')
  $('#nav-explorer').removeAttribute('aria-current')
  $(isExplorer() ? '#nav-explorer' : '#nav-overview').setAttribute('aria-current', 'page')
  if (isExplorer()) {
    page = 0
    renderTable()
  } else {
    renderStats()
    for (const key of Object.keys(panels)) draw(key)
  }
  $('#feedback').textContent =
    `${number(summary.total)} rides across ${filtered.length} days in the selected period.`
}

function exportData() {
  const rows = isExplorer() ? matches : filtered
  const file = new Blob([toCSV(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = `capital-bikeshare-${year === 'all' ? '2011-2012' : year}-${dayType()}${rows.length < filtered.length ? '-search' : ''}.csv`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  $('#feedback').textContent = `Exported ${rows.length} dates.`
}

for (const button of buttons) {
  button.addEventListener('click', () => {
    if (year === button.dataset.year) return
    year = button.dataset.year
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(button === b)))
    render()
  })
}
$('#days').addEventListener('change', render)
$('#export').addEventListener('click', exportData)
window.addEventListener('hashchange', () => {
  render()
  window.scrollTo({ top: 0 })
})
$('#query').addEventListener('input', () => {
  page = 0
  renderTable()
})
$('#clear-search').addEventListener('click', () => {
  $('#query').value = ''
  $('#query').focus()
  page = 0
  renderTable()
})
$$('[data-sort]').forEach((button) =>
  button.addEventListener('click', () => {
    direction = sort === button.dataset.sort ? -direction : -1
    sort = button.dataset.sort
    page = 0
    renderTable()
  }),
)
for (const [key, delta] of [
  ['prev', -1],
  ['next', 1],
]) {
  $('#' + key).addEventListener('click', () => {
    page += delta
    renderTable()
    if ($('.records').getBoundingClientRect().top < 0) $('.records').scrollIntoView()
  })
}

$$('[data-about]').forEach((button) => button.addEventListener('click', () => showDialog($('#about'))))
$$('dialog').forEach((dialog) => {
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close())
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return
    const rect = dialog.getBoundingClientRect()
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close()
  })
})
detail.addEventListener('close', () => {
  expandedChart?.destroy()
})

async function start() {
  initializePanels()
  loadIcons(document)
  intro()
  // Chart and KPI fonts are needed before the initially hidden panels are shown.
  const fonts = Promise.all([
    document.fonts.load('500 12px "IBM Plex Mono"'),
    document.fonts.load('700 16px Archivo'),
  ]).catch(() => {}) // CSS fallbacks keep the dashboard usable if fonts are unavailable.
  const response = await fetch('/data/rides.json')
  if (!response.ok) throw new Error('Ride data unavailable')
  const records = await response.json()
  await fonts
  data = prepare(records)
  $('#status').hidden = true
  render()
}

start().catch((error) => {
  console.error(error)
  $('#status').hidden = false
  $('#status').innerHTML = 'Unable to load the dashboard. <button>Try again</button>'
  $('#status button').addEventListener('click', () => location.reload())
})
