# VeloStat — Capital Bikeshare

VeloStat is a single-page ridership dashboard for Washington, D.C. It explores how bike rentals changed between 2011 and 2012, when demand peaked, and what share of trips registered and casual riders made.

**Vercel deployment** · Pending the first public deployment. Add the production URL here after deploying.

[Desktop screenshot](docs/desktop.png) · [Mobile screenshot](docs/mobile.png) · [Data explorer screenshot](docs/explorer.png)

![VeloStat showing monthly ride volume, rider mix, hourly activity and weekday patterns](docs/desktop.png)

## Findings

- Rentals rose from **1,243,103** in 2011 to **2,049,576** in 2012, an increase of **64.9%**.
- Saturday, September 15, 2012 was the busiest date, with **8,714 rides**.
- The busiest hour started at **5 PM on weekdays** and **1 PM on weekends**. Switch the day filter to compare the two patterns.
- Registered riders accounted for **81.2%** of the 3,292,679 rentals. Each trip counts once, so frequent riders can contribute many trips.

## Reading the charts

| Visualization | Chart.js type | What the chart measures |
| --- | --- | --- |
| Ride volume | Line | Rental totals for each year, aligned by month, quarter or calendar day. February 29 occurs only in 2012. |
| Rider mix | Pie with a center cutout | Hover over the ring to preview a share or select a rider type in the legend to keep it displayed. The legend gives exact totals. |
| Rides by hour | Bar | Counts by local start hour. The daily average divides each hour's total by the number of selected dates. |
| Rides by weekday | Bar | Totals by day of the week, or the average per matching weekday. Each weekday uses its own date count. |

Use the year and day controls to update the entire report. Weekdays include Monday through Friday, including holidays. The top strip shows total rides, the daily average, the busiest date and the busiest hour. Its miniature charts show chronological monthly totals, averages by weekday and totals by hour, respectively.

Click a chart card or press Enter on its title to read the summary and open **View chart data**. Click the chart again, click outside it or press Escape to return. Average values are rounded to the nearest ride for display. **Data explorer** supports date and weekday search, column sorting and pagination. **Export CSV** downloads every matching day, including all search results across pages in the explorer.

## Data and provenance

Hadi Fanaee-T (2013). [Bike Sharing](https://doi.org/10.24432/C5W894) [Dataset]. UCI Machine Learning Repository. Licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The underlying trip data comes from [Capital Bikeshare](https://capitalbikeshare.com/system-data).

The included [snapshot](public/data/rides.json) covers January 1, 2011 through December 31, 2012. It combines all **731** records from `day.csv` with **17,379** observations from `hour.csv`. Each record keeps the date, registered and casual counts, and 24 hourly totals. Weather and unrelated fields are omitted. Unreported hours remain null in the snapshot and blank in CSV exports. The sum of reported hours matches the published total on every date.

Related publication — H. Fanaee-T and J. Gama, [Event labeling combining ensemble detectors and background knowledge](https://doi.org/10.1007/s13748-013-0040-3), *Progress in Artificial Intelligence*.

### Rebuild the snapshot (optional)

The application already includes its data. To reproduce the transformation with Python 3, download the [original UCI archive](https://archive.ics.uci.edu/static/public/275/bike+sharing+dataset.zip) and pass its path to the script.

```sh
python3 scripts/prepare_data.py /path/to/bike+sharing+dataset.zip
```

The script checks both CSV files against their SHA-256 digests, verifies dates, reconciles daily and hourly counts, and writes `public/data/rides.json`.

## Run locally

Use Node.js 22.12 or later and npm. Node.js 24 LTS is recommended.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. The application uses HTML, CSS, JavaScript modules, Chart.js, Anime.js and Lucide. Vite bundles the dependencies, fonts and illustration locally. No API key or server-side database is required.

| Command | Purpose |
| --- | --- |
| `npm test` | Check data integrity, totals, filters, calendar alignment, search and CSV output. |
| `npm run build` | Create the static site in `dist/`. |
| `npm run preview` | Serve the production build locally. |
| `npx playwright install chromium` | Install the browser once for end-to-end tests. |
| `npm run test:e2e` | Build and test the dashboard in Chromium, including touch and responsive layouts. |

Set `CHROMIUM_PATH` to a compatible local browser executable to use an existing installation. The tests use port 4173. The interface honors reduced-motion preferences.

## Publish on GitHub and Vercel

1. Push the project's `main` branch to a GitHub repository accessible to the reviewer.
2. In Vercel, import that repository and select the folder containing `package.json` as the project root. The included `vercel.json` selects Vite, `npm run build` and `dist`.
3. Deploy and verify the production URL in a signed-out browser on both desktop and smartphone.
4. Replace the deployment line above with the public link. Commit and push the updated README.

## Design credits

The cycling illustration is by [Freepik](https://www.freepik.com/). ImageGen extended the park and skyline to the left for the 2172 × 724 banner. The animated background adapts [SelfMadeSystem’s pattern on Uiverse](https://uiverse.io/SelfMadeSystem/sweet-dolphin-36) with a light palette and a pointer highlight.

The dashboard takes cues from the soft shadows of [BlueCore](https://dribbble.com/shots/26778249-BlueCore-Dashboard-UI-Powering-Productivity-at-the-Core-Figma) and the chart layout in [Analytics, Charts & Reports](https://dribbble.com/shots/27938384-Dashboard-UI-Design-Analytics-Charts-Reports).

Plus Jakarta Sans is bundled through Fontsource. See [third-party notices](public/NOTICE.txt) for font, icon, library and dataset credits.
