# ServicePulse

A morning operations dashboard for comparing eight services across October 1–30, 2026. Start with the highest-ranked deterioration, narrow the service and date range, then check daily traffic, error trends and spending.

## Run locally

Use Node.js 24 with npm. From the repository root run `npm start`. The prestart script runs `npm ci` when the local npm installation marker or Concurrently is absent. First launch needs registry access. Open http://localhost:5173 and keep both processes running. No credentials or environment configuration required.

After installation

- `npm run dev` runs Vite and Express together without the installation check.
- `npm test` compiles the server and runs Jest fixtures and an October dataset smoke test.
- `npm run build` compiles server TypeScript to dist, type-checks the client and bundles it to client/dist.

## Deploy on Render

Create one Node.js Web Service using the Free instance type. Leave Root Directory blank so the build runs at the repository root. Alternatively, use the included render.yaml Blueprint. Automatic deploys are disabled in the Blueprint.

| Setting | Value |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:prod` |
| Health Check Path | `/api/health` |
| Required user variables | None |

Render supplies PORT. The .node-version file pins Node.js. Build tools are development dependencies, so keep --include=dev in the install command. The production command runs compiled JavaScript with the --production flag to select single-server mode. Express binds to 0.0.0.0, handles /api first, serves client/dist and returns index.html for HTML navigation. Keep service-usage.json at the repository root alongside both output directories.

To preview locally after installing dependencies, run `npm run build` then `npm run start:prod`. Stop the development server first if port 3000 is occupied. Open http://localhost:3000 and check /api/health. The service has no authentication, so deploying publicly exposes the dashboard and cleaned usage records.

## Data flow and HTTP API

Express reads service-usage.json once at startup. Restart after changing the file. Pure TypeScript functions validate, normalize and sort the rows in memory, then filter and aggregate on request. React uses local state, Tailwind CSS, Lucide and Recharts. Vite proxies /api to port 3000. Table search affects only visible rows.

| GET | Response |
| --- | --- |
| /api/health | API and dataset readiness |
| /api/services | Sorted normalized names |
| /api/usage | Cleaned rows |
| /api/dashboard | Filters, summary, daily metrics, services, ranked insights, full dataset range and quality |

The last two accept optional service, startDate and endDate. Use a listed name and inclusive YYYY-MM-DD dates, e.g. `/api/dashboard?service=search&startDate=2026-10-17&endDate=2026-10-30`. Invalid filters return 400. Unreadable or malformed source files return 503. Unexpected route errors return 500.

## Reading the numbers

Requests and errors are sums. Weighted error rate equals 100 × total errors / total requests and is unavailable without traffic. Mean daily p95 latency averages observed daily p95 values in milliseconds. An exact combined percentile requires request-level distributions. Costs sum valid reported charges in integer cents and may be incomplete.

The latest filtered date ends two adjacent seven-calendar-day windows. A service needs all 14 dates. An error alert requires both a 50% relative increase and a 0.2 percentage point increase. From zero only the absolute floor applies. Both periods need traffic. Latency needs all readings, a positive baseline and a 30% increase. Each trigger scores one point. Higher scores rank first, then alphabetical service name. These heuristics in server/analytics.ts support investigation and do not establish SLO compliance or causation.

## Data quality and limitations

241 input rows yield 239 observations. The original file stays unchanged.

- Removed the exact October 12 payments-api duplicate. Sorted by date and service, including the misplaced October 25 ledger row.
- Preserved null latency for media-resize on October 5 and auth-api on October 15. Excluded both readings from means.
- Treated the October 9 search charge of −$130.28 as invalid because no credit policy is supplied. Returned null for that charge and retained traffic, errors and latency.
- Trimmed and lowercased names. For conflicts by date, service and region, assumed the sole canonical spelling is authoritative. Without a unique canonical row all conflicting rows are excluded. October 19 Payments-API remains quarantined in the source. Its identity is uncertain, so web-gateway remains missing that day.
- Invalid required fields, dates, counts, numeric types and negative latency exclude a row. Missing dates are checked against the eight expected services within observed bounds. No gaps are filled.

The snapshot has one region per service. Multi-region inputs would need an explicit weighting policy for latency. A useful next step would be a review queue with source references and an audit trail for resolving conflicting records.
