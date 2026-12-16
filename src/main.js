import { animate, stagger, waapi } from 'animejs'
import {
  createIcons,
  LayoutGrid,
  MapPin,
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
  MapPin,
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
const light = $('.sky-light')
const finePointer = matchMedia('(hover: hover) and (pointer: fine)')
let expandedChart
let dialogSource
let dialogMotion

let lightFrame, lightX, lightY
window.addEventListener('pointermove', ({ clientX, clientY }) => {
  if (reducedMotion.matches || !finePointer.matches || detail.open || $('#about').open) return
  lightX = clientX
  lightY = clientY
  if (lightFrame) return
  lightFrame = requestAnimationFrame(() => {
    light.style.transform = `translate3d(${lightX}px, ${lightY}px, 0)`
    lightFrame = null
  })
})

function intro() {
  if (reducedMotion.matches) return
  animate('.art img', {
    x: ['5%', '0%'],
    scale: [1.07, 1],
    opacity: [0, 1],
    duration: 950,
    ease: 'out(4)',
  })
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
  const points = values.map((value, i) => ({
    x: 1 + (94 * i) / (values.length - 1),
    y: 40 - (value / max) * 36,
  }))
  let path = `M1,${points[0].y}`
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1]
    const { x, y } = points[i]
    const middle = (x + previous.x) / 2
    path += ` C${middle},${previous.y} ${middle},${y} ${x},${y}`
  }
  return `<defs><linearGradient id="wash" x2="0" y2="1">
    <stop offset="0" stop-color="currentColor" stop-opacity=".4"/>
    <stop offset="1" stop-color="currentColor" stop-opacity="0"/>
  </linearGradient></defs>
  <path d="${path} V42 H1Z" fill="url(#wash)"/>
  <path d="${path}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>`
}

function sparkBars(values) {
  const max = Math.max(...values)
  const step = Math.min(14, 96 / values.length)
  return values
    .map((v, i) => {
      const height = v ? Math.max(2, (v / max) * 38) : 38
      const opacity = v === max ? 1 : v ? 0.18 + (v / max) * 0.45 : 0.08
      const x = 96 - (values.length - i) * step
      return `<rect x="${x}" y="${40 - height}" width="${step * 0.64}" height="${height}"
      rx="${step * 0.3}" fill="currentColor" opacity="${opacity}"/>`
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
  const averages = weekdays.map((label) => summary.weekday.find((d) => d.label === label)?.average ?? 0)
  $('#day-mini').innerHTML = sparkBars(averages)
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

function zoomOrigin(dialog) {
  const card = dialogSource?.getBoundingClientRect()
  if (!card?.width) return 'scale(0.82)'

  // Start within the visible part of a card, even after scrolling partway past it.
  const top = Math.max(card.top, $('header').getBoundingClientRect().bottom)
  const bottom = Math.min(card.bottom, window.innerHeight)
  const x = card.left + card.width / 2 - document.documentElement.clientWidth / 2
  const y = (top + bottom - window.innerHeight) / 2
  const scale = Math.min(0.62, card.width / dialog.offsetWidth, card.height / dialog.offsetHeight)
  return `translate(${x}px, ${y}px) scale(${scale})`
}

function showDialog(dialog, source, renderContent) {
  dialogSource = source
  dialog.showModal()
  dialog.scrollTop = 0
  // Let Chart.js measure the full-size canvas before applying the zoom.
  renderContent?.()
  if (reducedMotion.matches) return

  // A single native transform keeps the motion independent of Chart.js redraws.
  dialogMotion = waapi.animate(dialog, {
    transform: { from: zoomOrigin(dialog), to: 'none' },
    duration: source ? 540 : 280,
    ease: source ? 'cubic-bezier(.38, .08, .22, 1.08)' : 'outCubic',
    onComplete: () => {
      dialog.style.removeProperty('transform')
      dialogMotion = null
    },
  })
}

function closeDialog(dialog, immediate = false) {
  if (!dialog.open || (dialog.classList.contains('closing') && !immediate)) return
  dialogMotion?.cancel()
  const finish = () => {
    dialog.close()
    if (dialog === detail) {
      expandedChart?.destroy()
      expandedChart = null
    }
    dialog.classList.remove('closing')
    dialogMotion = null
    dialogSource = null
    dialog.style.removeProperty('transform')
    dialog.style.removeProperty('opacity')
  }
  if (immediate || reducedMotion.matches) return finish()

  dialog.classList.add('closing')
  dialogMotion = waapi.animate(dialog, {
    transform: zoomOrigin(dialog),
    opacity: { to: 0, delay: dialogSource ? 190 : 0, duration: 140 },
    duration: dialogSource ? 330 : 180,
    ease: 'inOutQuad',
    onComplete: finish,
  })
}

function expand(key) {
  const container = $('#large-chart')
  container.className = 'panel ' + key
  container.innerHTML = chartMarkup(key, true)
  if (key === 'mix') container.dataset.share = $('#panel-mix').dataset.share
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
  showDialog(detail, $('#panel-' + key), () => draw(key, container))
}

function isChartSurface(event) {
  if (event.target.closest('.select, .chart-key button, details')) return false
  const selection = window.getSelection()
  return !event.detail || selection.isCollapsed || !event.currentTarget.contains(selection.anchorNode)
}

function initializePanels() {
  for (const key of Object.keys(panels)) {
    const container = document.createElement('section')
    container.className = 'panel ' + key
    container.id = 'panel-' + key
    container.innerHTML = chartMarkup(key)
    container.querySelector('select')?.addEventListener('change', () => draw(key))
    container.addEventListener('click', (event) => {
      if (!isChartSurface(event)) return
      // Give the native dialog a keyboard focus target to return to on close.
      container.querySelector('.expand').focus({ preventScroll: true })
      expand(key)
    })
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
  const entering = !summary || $(isExplorer() ? '#explorer-panel' : '#overview-panel').hidden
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
  if (entering && !reducedMotion.matches) {
    animate(isExplorer() ? '.explorer' : '.stat, .charts .panel', {
      y: [16, 0],
      opacity: [0, 1],
      delay: stagger(55),
      duration: 550,
      ease: 'out(3)',
    })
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
    const records = $('.records')
    if (records.getBoundingClientRect().top < $('header').offsetHeight) records.scrollIntoView()
  })
}

$$('[data-about]').forEach((button) => button.addEventListener('click', () => showDialog($('#about'))))
$$('dialog').forEach((dialog) => {
  dialog.addEventListener('cancel', (event) => {
    // A second Escape can force a native close before the exit animation ends.
    event.preventDefault()
    closeDialog(dialog, !event.cancelable)
  })
  dialog.addEventListener('click', (event) => {
    if (dialog === detail) {
      if (isChartSurface(event)) closeDialog(dialog)
      return
    }
    if (event.target.closest('[data-close]')) return closeDialog(dialog)
    if (event.target !== dialog) return
    const rect = dialog.getBoundingClientRect()
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      closeDialog(dialog)
  })
})

async function start() {
  initializePanels()
  loadIcons(document)
  intro()
  // Chart and KPI fonts are needed before the initially hidden panels are shown.
  const fonts = document.fonts.load('600 14px "Plus Jakarta Sans"').catch(() => {})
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
