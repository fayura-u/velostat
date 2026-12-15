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

const orange = '#ff520f'
const ink = '#201f1c'
const paper = '#fffefa'
const mono = '"IBM Plex Mono", monospace'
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
      ${expanded ? '' : `<h2>${title}</h2>`}
      <div class="chart-controls">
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
        ${
          expanded
            ? ''
            : `<button type="button" class="icon expand" aria-label="Expand ${title}" aria-haspopup="dialog">
          <i data-lucide="maximize-2"></i>
        </button>`
        }
      </div>
    </div>
    <div class="chart-key"></div>
    <div class="canvas"><canvas role="img" aria-label="${title}"></canvas></div>`
}

// A single model supplies the canvas, accessible table, and chart description.
export function modelFor(key, choice, rows, summary) {
  if (key === 'trend') {
    const { series, labels } = trends(rows, choice)
    const highest = Math.max(...series.flatMap((s) => s.values))
    const peak = series.find((s) => s.values.includes(highest))
    const period = labels[peak.values.indexOf(highest)] + ' ' + peak.year
    return {
      labels,
      series: series.map(({ year, values }) => ({
        label: String(year),
        values,
        color: year === 2012 ? orange : ink,
      })),
      unit: 'rides',
      description: `${period} had the most rides in this selection (${number(highest)}). Each line shows ${choice.toLowerCase()} totals for one year.`,
    }
  }
  if (key === 'mix') {
    const values = [summary.registered, summary.casual]
    return {
      labels: ['Registered', 'Casual'],
      colors: [orange, ink],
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
      ' Orange marks the highest value.',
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
        (label, i) => `<div>
      <span style="--swatch:${model.colors[i]}"><b></b>${label}</span>
      <strong>${number(model.series[0].values[i])}</strong>
    </div>`,
      )
      .join('')
  } else {
    const { values } = model.series[0]
    const max = Math.max(...values)
    node.innerHTML = `<span class="max"><b></b>${model.labels[values.indexOf(max)]} peak</span>
      <span>${number(max)} ${model.unit}</span>`
  }
}

const sliceLabels = {
  id: 'sliceLabels',
  afterDatasetsDraw(chart) {
    const { ctx } = chart
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    chart.getDatasetMeta(0).data.forEach((arc, i) => {
      const { x, y, startAngle, endAngle, outerRadius: radius } = arc
      const angle = (startAngle + endAngle) / 2
      const r = radius * (i ? 0.64 : 0.41)
      const size = Math.min(i ? 20 : 30, radius * (i ? 0.17 : 0.27))
      ctx.font = `750 ${size}px Archivo, sans-serif`
      ctx.fillStyle = i ? 'white' : ink
      ctx.fillText(chart.data.shares[i], x + Math.cos(angle) * r, y + Math.sin(angle) * r)
    })
    ctx.restore()
  },
}

const guide = {
  id: 'guide',
  beforeDatasetsDraw(chart) {
    const point = chart.getActiveElements()[0]
    if (!point) return
    const {
      ctx,
      chartArea: { top, bottom },
    } = chart
    ctx.save()
    ctx.setLineDash([3, 3])
    ctx.strokeStyle = '#928e86'
    ctx.beginPath()
    ctx.moveTo(point.element.x, top)
    ctx.lineTo(point.element.x, bottom)
    ctx.stroke()
    ctx.restore()
  },
}

function datasets(key, model, frequency) {
  if (key === 'mix')
    return [
      {
        data: model.series[0].values,
        backgroundColor: model.colors,
        borderColor: paper,
        borderWidth: 3,
        hoverOffset: 6,
        hoverBorderColor: paper,
      },
    ]
  if (key === 'trend') {
    const dense = frequency === 'Daily'
    return model.series.map(({ label, values, color }, index) => ({
      label,
      data: values,
      borderColor: color,
      borderWidth: dense ? 1.6 : 3,
      pointBackgroundColor: paper,
      pointBorderWidth: 2.3,
      pointBorderColor: color,
      pointRadius: dense ? 0 : 3.6,
      pointHoverRadius: 5,
      pointHoverBackgroundColor: color,
      pointHoverBorderColor: paper,
      pointHoverBorderWidth: 2,
      spanGaps: true,
      tension: dense ? 0 : 0.34,
      cubicInterpolationMode: dense ? 'default' : 'monotone',
      fill: index === 0 && !dense,
      backgroundColor({ chart }) {
        const { chartArea, ctx } = chart
        if (!chartArea) return color
        const gradient = ctx.createLinearGradient(0, chartArea.top, 0, chartArea.bottom)
        gradient.addColorStop(0, color + '35')
        gradient.addColorStop(1, color + '02')
        return gradient
      },
    }))
  }
  const { values } = model.series[0]
  const max = Math.max(...values)
  return [
    {
      data: values,
      backgroundColor: values.map((v) => (v === max ? orange : ink)),
      borderRadius: 2,
      categoryPercentage: 0.88,
      barPercentage: 0.8,
      maxBarThickness: 38,
    },
  ]
}

function scales(key, frequency) {
  const tick = {
    color: '#635f59',
    font: { family: mono, size: ({ chart }) => (chart.width < 450 ? 10 : 11.5) },
  }
  const trend = key === 'trend'
  const hours = key === 'hours'
  const dense = trend && frequency === 'Daily'
  return {
    x: {
      grid: { display: false },
      border: { color: '#c9c6bf' },
      ticks: {
        ...tick,
        padding: 7,
        maxRotation: 0,
        autoSkip: dense,
        maxTicksLimit: ({ chart }) => (chart.width < 470 ? 5 : 9),
        callback(value, i) {
          const width = this.chart.width
          const label = this.getLabelForValue(value)
          if (hours) return i % (width < 480 ? 6 : 3) === 0 ? label.replace(' ', '') : ''
          if (trend && !dense && width < 450 && frequency === 'Monthly') return label[0]
          return label
        },
      },
    },
    y: {
      beginAtZero: true,
      border: { display: false, dash: [4, 4] },
      grid: { color: '#dad7d0', drawTicks: false },
      ticks: {
        ...tick,
        padding: 10,
        maxTicksLimit: 6,
        precision: 0,
        callback: (value) => compact.format(value).toLowerCase(),
      },
    },
  }
}

export function renderChart(container, key, model) {
  const canvas = container.querySelector('canvas')
  const frequency = container.querySelector('select')?.value
  const pie = key === 'mix'
  const type = pie ? 'pie' : key === 'trend' ? 'line' : 'bar'
  drawKey(container.querySelector('.chart-key'), key, model)
  canvas.setAttribute('aria-label', panels[key].title + '. ' + model.description)
  Chart.getChart(canvas)?.destroy()
  return new Chart(canvas, {
    type,
    data: { labels: model.labels, datasets: datasets(key, model, frequency), shares: model.shares },
    plugins: pie ? [sliceLabels] : type === 'line' ? [guide] : [],
    options: {
      maintainAspectRatio: false,
      responsive: true,
      color: ink,
      animation: reducedMotion.matches
        ? false
        : { duration: 570, easing: 'easeOutQuart', animateRotate: false, animateScale: pie },

      layout: { padding: pie ? 5 : { right: 8, top: 2 } },
      interaction: pie ? { mode: 'nearest', intersect: true } : { mode: 'index', intersect: false },
      scales: pie ? {} : scales(key, frequency),
      plugins: {
        tooltip: {
          backgroundColor: '#201f1cf5',
          titleFont: { family: 'Archivo', size: 14 },
          bodyFont: { family: 'Archivo', size: 13 },
          padding: 12,
          cornerRadius: 5,
          bodySpacing: 6,
          displayColors: key === 'trend',
          boxPadding: 5,
          callbacks: {
            label: (c) => {
              const label = key === 'trend' ? c.dataset.label + '  ' : ''
              return `${label}${number(c.raw)} ${model.unit}`
            },
            labelColor: (c) => ({ backgroundColor: c.dataset.borderColor, borderColor: 'transparent' }),
          },
        },
      },
    },
  })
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
