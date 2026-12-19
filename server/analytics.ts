import { clean, offset, Usage } from "./clean";
export type Filters = {
  service?: string;
  startDate?: string;
  endDate?: string;
};
export function select(rows: Usage[], f: Filters) {
  return rows.filter(
    (r) =>
      (!f.service || r.service === f.service) &&
      (!f.startDate || r.date >= f.startDate) &&
      (!f.endDate || r.date <= f.endDate),
  );
}
export function metrics(rows: Usage[]) {
  let requests = 0,
    errors = 0,
    cents = 0,
    charges = 0,
    total = 0,
    samples = 0;
  for (const r of rows) {
    requests += r.requests;
    errors += r.errors;
    if (r.cost_usd !== null) {
      charges++;
      cents += Math.round(r.cost_usd * 100);
    }
    if (r.p95_ms !== null) {
      samples++;
      total += r.p95_ms;
    }
  }
  return {
    requests,
    errors,
    errorRate: requests ? (100 * errors) / requests : null,
    cost: charges ? cents / 100 : null,
    latency: samples ? total / samples : null,
  };
}
const thresholds = { errorFactor: 1.5, minPoints: 0.2, latencyFactor: 1.3 };
export function compare(rows: Usage[], end: string, limits = thresholds) {
  const start = offset(end, -13),
    mid = offset(end, -6);
  const window = rows.filter((r) => r.date >= start && r.date <= end);
  if (new Set(window.map((r) => r.date)).size !== 14) return;
  const previous = metrics(window.filter((r) => r.date < mid)),
    recent = metrics(window.filter((r) => r.date >= mid));
  const a = previous.errorRate,
    b = recent.errorRate;
  const errorUp =
    a !== null &&
    b !== null &&
    b >= a * limits.errorFactor &&
    b >= a + limits.minPoints;
  const latencyUp =
    window.every((r) => r.p95_ms !== null) &&
    previous.latency !== null &&
    previous.latency > 0 &&
    recent.latency !== null &&
    recent.latency >= previous.latency * limits.latencyFactor;
  if (errorUp || latencyUp)
    return {
      service: rows[0].service,
      start,
      mid,
      end,
      previous,
      recent,
      errorUp,
      latencyUp,
      score: Number(errorUp) + Number(latencyUp),
    };
}
export function dashboard(
  data: ReturnType<typeof clean>,
  filters: Filters = {},
) {
  const { range, quality } = data,
    rows = select(data.rows, filters);
  const daily = Array.from(new Set(rows.map((r) => r.date)), (date) => ({
    date,
    ...metrics(rows.filter((r) => r.date === date)),
  }));
  const insights: NonNullable<ReturnType<typeof compare>>[] = [];
  const services = Array.from(
    new Set(rows.map((r) => r.service)),
    (service) => {
      const group = rows.filter((r) => r.service === service);
      const alert = compare(group, rows[rows.length - 1].date);
      if (alert) insights.push(alert);
      return {
        service,
        region: [...new Set(group.map((r) => r.region))].join(", "),
        attention: !!alert,
        ...metrics(group),
      };
    },
  );
  insights.sort(
    (a, b) => b.score - a.score || a.service.localeCompare(b.service),
  );
  services.sort(
    (a, b) =>
      Number(b.attention) - Number(a.attention) ||
      (b.errorRate ?? -1) - (a.errorRate ?? -1),
  );
  return {
    range,
    quality,
    filters,
    summary: metrics(rows),
    services,
    daily,
    insights,
  };
}
export type Dashboard = ReturnType<typeof dashboard>;
