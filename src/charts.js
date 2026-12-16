import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  PieController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Filler,
} from 'chart.js'
import { number, percentage, trends, hourLabel } from './data.js'

Chart.register(
  LineController,
  LineElement,
  PointElement,
  BarController,
  BarElement,
  PieController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Filler,
)

const blue = '#0785fc'
const teal = '#00c5c6'
const ink = '#142442'
const font = '"Plus Jakarta Sans", Arial, sans-serif'
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

export const panels = {
  trend: { title: 'Ride volume', options: ['Monthly', 'Quarterly', 'Daily'] },
  mix: { title: 'Rider mix' },
  hours: { title: 'Rides by hour', options: ['Daily avg.', 'Total'] },
  days: { title: 'Rides by weekday', options: ['Daily avg.', 'Total'] },
}

export function chartMarkup(key, expanded = false) {
  const { title, options } = panels[key]
  return `<div class="panel-head">
      ${expanded ? '' : `<h2><button class="expand" type="button" aria-haspopup="dialog" aria-controls="detail">${title}</button></h2>`}
      ${
        options
          ? `<label class="select">
          <select aria-label="${title} grouping">
            ${options.map((o) => `<option>${o}</option>`).join('')}
          </select>
          <i data-lucide="chevron-down"></i>
        </label>`
          : ''
      }
    </div>
    <div class="chart-key"></div>
    <div class="canvas">
      <canvas role="img" aria-label="${title}"></canvas>
      ${key === 'mix'
        ? '<div class="mix-center" aria-hidden="true"><strong></strong><span></span></div>'
        : '<div class="chart-tip" aria-hidden="true"></div>'}
    </div>`
}

// A single model supplies the canvas, accessible table, and chart description.
export function modelFor(key, choice, rows, summary) {
  if (key === 'trend') {
    const { series, labels } = trends(rows, choice)
    const peaks = series.map(({ year, values }) => {
      const value = Math.max(...values)
      return { value, index: values.indexOf(value), year }
    })
    const peak = peaks.reduce((a, b) => (a.value >= b.value ? a : b))
    const period = labels[peak.index] + ' ' + peak.year
    return {
      labels,
      peaks,
      series: series.map(({ year, values }) => ({
        label: String(year),
        values,
        color: year === 2012 ? blue : teal,
      })),
      unit: 'rides',
      description: `${period} had the most rides in this selection (${number(peak.value)}). Each line shows ${choice.toLowerCase()} totals for one year.`,
    }
  }
  if (key === 'mix') {
    const values = [summary.registered, summary.casual]
    return {
      labels: ['Registered', 'Casual'],
      colors: [blue, teal],
      series: [{ label: 'Rides', values }],
      unit: 'rides',
      shares: values.map((value) => percentage(value, summary.total)),
      description: `Registered riders made ${percentage(summary.registered, summary.total)} of the ${number(summary.total)} rides in this selection. Each rental counts as one ride.`,
    }
  }
  const avg = choice === 'Daily avg.'
  const hours = key === 'hours'
  const values = hours
    ? summary.hours.map((v) => (avg ? v / summary.count : v))
    : summary.weekday.map((d) => (avg ? d.average : d.total))
  const unit = avg ? 'rides per day' : 'rides'
  return {
    labels: hours ? values.map((_, i) => hourLabel(i)) : summary.weekday.map((d) => d.label),
    series: [{ label: avg ? 'Daily average' : 'Total rides', values }],
    unit,
    description:
      (hours
        ? `Rides by local start time in Washington, D.C. Each bar covers one hour.${avg ? ' Totals are divided by the ' + number(summary.count) + ' selected dates.' : ''}`
        : `Rides by day of the week.${avg ? ' Each average uses only the matching dates for that weekday.' : ''}`) +
      ' The darkest bar marks the highest value.',
  }
}

function drawKey(node, key, model) {
  if (key === 'trend') {
    node.innerHTML = model.series
      .map((s) => `<span style="--swatch:${s.color}"><b></b>${s.label}</span>`)
      .join('')
  } else if (key === 'mix') {
    node.innerHTML = model.labels
      .map(
        (label, i) => `<button type="button" style="--swatch:${model.colors[i]}"
        aria-label="Show ${label} share, ${model.shares[i]}, ${number(model.series[0].values[i])} rides">
        <span><b></b>${label}</span>
        <strong>${number(model.series[0].values[i])}</strong>
      </button>`,
      )
      .join('')
  } else {
    const { values } = model.series[0]
    const max = Math.max(...values)
    node.innerHTML = `<span class="max"><b></b>${model.labels[values.indexOf(max)]} peak</span>
      <span>${number(max)} ${model.unit}</span>`
  }
}

function verticalGradient(chart, top, bottom) {
  if (!chart.chartArea) return top
  const gradient = chart.ctx.createLinearGradient(0, chart.chartArea.top, 0, chart.chartArea.bottom)
  gradient.addColorStop(0, top)
  gradient.addColorStop(1, bottom)
  return gradient
}

// Match the raised white rim and center to the current arc geometry.
const ring = {
  id: 'ring',
  beforeDatasetsDraw(chart) {
    const { ctx } = chart
    const { x, y, outerRadius } = chart.getDatasetMeta(0).data[0]
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, outerRadius + 8, 0, Math.PI * 2)
    ctx.fillStyle = '#fff'
    ctx.fill()
    ctx.restore()
  },
  afterDatasetsDraw(chart) {
    const { ctx } = chart
    const { x, y, innerRadius } = chart.getDatasetMeta(0).data[0]
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, innerRadius + 1, 0, Math.PI * 2)
    ctx.fillStyle = verticalGradient(chart, '#ffffff', '#f8fbff')
    ctx.shadowColor = '#06396933'
    ctx.shadowBlur = 13 * chart.currentDevicePixelRatio
    ctx.shadowOffsetY = 5 * chart.currentDevicePixelRatio
    ctx.fill()
    ctx.restore()
  },
}

function setupMix(container, chart, model) {
  const center = container.querySelector('.mix-center')
  const buttons = container.querySelectorAll('.chart-key button')
  let selected = Number(container.dataset.share ?? 0)
  function showShare(i) {
    const value = center.querySelector('strong')
    if (value.textContent === model.shares[i]) return
    value.textContent = model.shares[i]
    center.querySelector('span').textContent = model.labels[i]
    center.classList.toggle('casual', i === 1)
    if (!reducedMotion.matches) {
      center.animate(
        [{ opacity: 0.4, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 200, easing: 'ease-out' },
      )
    }
  }
  function highlight(i) {
    showShare(i)
    chart.setActiveElements([{ datasetIndex: 0, index: i }])
    chart.update('none')
  }
  function reset() {
    showShare(selected)
    chart.setActiveElements([])
    chart.update('none')
  }
  function select(i) {
    selected = i
    container.dataset.share = i
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', index === i))
    showShare(i)
  }
  buttons.forEach((button, i) => {
    button.onpointerenter = button.onfocus = () => highlight(i)
    button.onpointerleave = button.onblur = reset
    button.onclick = () => select(i)
  })
  chart.options.onHover = (_, active) => showShare(active[0]?.index ?? selected)
  chart.canvas.onpointerleave = () => showShare(selected)
  select(selected)
}

const guide = {
  id: 'guide',
  beforeDatasetsDraw(chart) {
    const point = chart.getActiveElements()[0]
    if (!point) return
    const { ctx, chartArea: { top, bottom } } = chart
    ctx.save()
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = '#8ab1d9'
    ctx.beginPath()
    ctx.moveTo(point.element.x, top)
    ctx.lineTo(point.element.x, bottom)
    ctx.stroke()
    ctx.restore()
  },
  afterDatasetsDraw(chart) {
    if (chart.getActiveElements().length || chart.data.labels.length > 12) return
    const { ctx, chartArea } = chart
    ctx.save()
    ctx.font = 'bold 12px ' + font
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    chart.data.peaks.forEach(({ value, index }, datasetIndex) => {
      const { x, y } = chart.getDatasetMeta(datasetIndex).data[index]
      const color = chart.data.datasets[datasetIndex].borderColor
      const text = number(value)
      const width = ctx.measureText(text).width + 22
      const left = Math.max(chartArea.left, Math.min(x - width / 2, chart.width - width - 6))
      const top = datasetIndex === 0 ? Math.max(1, y - 43) : y + 15
      if (top + 27 > chartArea.bottom) return

      ctx.fillStyle = color
      ctx.strokeStyle = 'white'
      ctx.lineWidth = 2.5
      ctx.shadowColor = color + '80'
      ctx.shadowBlur = 10 * chart.currentDevicePixelRatio
      ctx.shadowOffsetY = 3 * chart.currentDevicePixelRatio
      ctx.beginPath()
      ctx.arc(x, y, 6, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()

      ctx.fillStyle = 'white'
      ctx.shadowColor = '#274f8a38'
      ctx.beginPath()
      ctx.roundRect(left, top, width, 27, 8)
      ctx.fill()
      ctx.shadowColor = 'transparent'
      ctx.fillStyle = ink
      ctx.fillText(text, left + width / 2, top + 13)
    })
    ctx.restore()
  },
}

function showTip({ chart, tooltip }) {
  const tip = chart.canvas.parentElement.querySelector('.chart-tip')
  tip.setAttribute('aria-hidden', !tooltip.opacity)
  if (!tooltip.opacity) return
  const lines = tooltip.dataPoints.map(({ dataset, raw }) => {
    const year = dataset.label
      ? `<i style="background:${dataset.borderColor}"></i><span>${dataset.label}</span>`
      : ''
    return `<div>${year}${number(raw)} ${chart.data.unit}</div>`
  })
  tip.innerHTML = tooltip.title[0] + lines.join('')
  const { caretX, caretY } = tooltip
  const width = tip.offsetWidth
  const height = tip.offsetHeight
  const space = chart.width - width
  // Offset the tooltip from the hovered points, including near the plot edges.
  const left = caretX + 16 <= space ? caretX + 16 : caretX - width - 16
  const top = Math.max(0, Math.min(caretY - height / 2, chart.height - height))
  tip.style.transform = `translate(${Math.max(0, Math.min(left, space))}px, ${top}px)`
}

function datasets(key, model, frequency) {
  if (key === 'mix') {
    return [{
      data: model.series[0].values,
      backgroundColor: ({ chart, dataIndex }) => dataIndex === 0
        ? verticalGradient(chart, '#0760fa', '#10baff')
        : verticalGradient(chart, '#06d2ca', '#0eacbd'),
      borderWidth: 0,
      borderRadius: 5,
      spacing: 4,
      hoverOffset: 6,
    }]
  }
  if (key === 'trend') {
    const dense = frequency === 'Daily'
    return model.series.map(({ label, values, color }) => ({
      label,
      order: label === '2012' ? 1 : 0,
      data: values,
      borderColor: color,
      borderWidth: dense ? 1.6 : 3,
      pointRadius: 0,
      pointHoverRadius: 5.5,
      pointHoverBackgroundColor: color,
      pointHoverBorderColor: '#fff',
      pointHoverBorderWidth: 2.5,
      spanGaps: true,
      cubicInterpolationMode: dense ? 'default' : 'monotone',
      fill: !dense,
      backgroundColor: ({ chart }) => verticalGradient(chart, color + 'ad', color + '04'),
    }))
  }
  const { values } = model.series[0]
  const max = Math.max(...values)
  const hourly = key === 'hours'
  const peak = hourly ? ['#0363ff', '#25b7ff'] : ['#7540fa', '#ac91ff']
  const regular = hourly ? ['#4bb6ff', '#c7e8ff'] : ['#a997ff', '#e2dcff']
  return [{
    data: values,
    backgroundColor: ({ chart, dataIndex }) =>
      verticalGradient(chart, ...(values[dataIndex] === max ? peak : regular)),
    hoverBackgroundColor: hourly ? blue : '#865ff9',
    borderRadius: 7,
    categoryPercentage: hourly ? 0.84 : 0.72,
    barPercentage: 0.8,
    maxBarThickness: hourly ? 25 : 40,
  }]
}

function scales(key, frequency) {
  const tick = {
    color: '#65758f',
    font: { family: font, weight: 550, size: ({ chart }) => (chart.width < 450 ? 10.5 : 12) },
  }
  const trend = key === 'trend'
  const hours = key === 'hours'
  const dense = trend && frequency === 'Daily'
  return {
    x: {
      grid: { display: false },
      border: { display: false },
      ticks: {
        ...tick,
        padding: 6,
        maxRotation: 0,
        autoSkip: dense,
        maxTicksLimit: ({ chart }) => (chart.width < 470 ? 5 : 9),
        callback(value, i) {
          const width = this.chart.width
          const label = this.getLabelForValue(value)
          if (hours) return i % (width < 480 ? 6 : 3) === 0 ? label.replace(' ', '') : ''
          if (trend && !dense && width < 435 && frequency === 'Monthly') return i % 2 ? '' : label
          return label
        },
      },
    },
    y: {
      beginAtZero: true,
      border: { display: false, dash: [4, 4] },
      grid: { color: '#e1e9f4', drawTicks: false },
      ticks: {
        ...tick,
        padding: 10,
        maxTicksLimit: 6,
        precision: 0,
        callback: (value) => compact.format(value),
      },
    },
  }
}

export function renderChart(container, key, model) {
  const canvas = container.querySelector('canvas')
  const frequency = container.querySelector('select')?.value
  const mix = key === 'mix'
  const trend = key === 'trend'
  const type = mix ? 'pie' : trend ? 'line' : 'bar'
  let chart = Chart.getChart(canvas)
  const openingDetail = container.id === 'large-chart' && !chart
  drawKey(container.querySelector('.chart-key'), key, model)
  canvas.setAttribute('aria-label', panels[key].title + '. ' + model.description)
  const data = {
    labels: model.labels,
    datasets: datasets(key, model, frequency),
    peaks: model.peaks,
    unit: model.unit,
  }
  const options = {
    maintainAspectRatio: false,
    responsive: true,
    animation: reducedMotion.matches || openingDetail ? false : {
      duration: 740,
      easing: 'easeOutQuart',
      animateRotate: true,
      delay: ({ type, dataIndex, mode }) => {
        if (type !== 'data' || mode !== 'default' || mix || frequency === 'Daily') return 0
        return dataIndex * (key === 'hours' ? 10 : 22)
      },
    },
    transitions: {
      active: { animation: { duration: reducedMotion.matches ? 0 : 160 } },
      attach: { animation: { duration: 0 } },
    },
    layout: { padding: mix ? 14 : { right: 9, top: trend && frequency !== 'Daily' ? 33 : 8 } },
    interaction: mix ? { mode: 'nearest', intersect: true } : { mode: 'index', intersect: false },
    scales: mix ? {} : scales(key, frequency),
    plugins: {
      tooltip: mix ? { enabled: false } : {
        enabled: false,
        position: 'nearest',
        itemSort: (a, b) => a.datasetIndex - b.datasetIndex,
        external: showTip,
      },
    },
  }
  if (mix) options.cutout = '71%'

  if (chart) {
    chart.setActiveElements([])
    chart.tooltip.setActiveElements([], { x: 0, y: 0 })
    const tip = container.querySelector('.chart-tip')
    if (tip) tip.setAttribute('aria-hidden', true)
    // Preserve the dataset objects so Chart.js can interpolate from the previous selection.
    data.datasets = data.datasets.map((dataset) => {
      const previous = chart.data.datasets.find((item) => item.label === dataset.label)
      return previous ? Object.assign(previous, dataset) : dataset
    })
    chart.data = data
    chart.options = options
    chart.update()
  } else {
    chart = new Chart(canvas, { type, data, plugins: mix ? [ring] : trend ? [guide] : [], options })
  }
  if (mix) setupMix(container, chart, model)
  return chart
}

export function modelTable(model) {
  const columns = ['Group', ...model.series.map((s) => s.label)]
  if (model.shares) columns.push('Share')
  const heading = columns.map((c) => `<th scope="col">${c}</th>`).join('')
  const rows = model.labels
    .map((label, i) => {
      const cells = model.series.map((s) => (s.values[i] === null ? '—' : number(s.values[i])))
      if (model.shares) cells.push(model.shares[i])
      return `<tr><th scope="row">${label}</th>${cells.map((v) => `<td>${v}</td>`).join('')}</tr>`
    })
    .join('')
  return `<table><thead><tr>${heading}</tr></thead><tbody>${rows}</tbody></table>`
}
