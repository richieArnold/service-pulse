export type Usage = {
  date: string;
  service: string;
  region: string;
  requests: number;
  errors: number;
  p95_ms: number | null;
  cost_usd: number | null;
};
export const expected = [
  "auth-api",
  "payments-api",
  "search",
  "notifications",
  "reports",
  "media-resize",
  "web-gateway",
  "ledger",
];
export function validDate(s: string) {
  return (
    /^\d{4}-\d\d-\d\d$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function offset(date: string, n: number) {
  return new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
}
const numeric = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x);
const count = (x: unknown): x is number =>
  numeric(x) && Number.isSafeInteger(x) && x >= 0;
function valid(x: unknown): x is Usage & { cost_usd: number } {
  if (!x || typeof x !== "object") return false;
  const r = x as Partial<Usage>;
  return (
    typeof r.date === "string" &&
    validDate(r.date) &&
    typeof r.service === "string" &&
    !!r.service.trim() &&
    typeof r.region === "string" &&
    !!r.region.trim() &&
    count(r.requests) &&
    count(r.errors) &&
    r.errors <= r.requests &&
    numeric(r.cost_usd) &&
    (r.p95_ms === null || (numeric(r.p95_ms) && r.p95_ms >= 0))
  );
}
export function clean(input: unknown, roster = expected) {
  if (!Array.isArray(input)) throw Error("Expected array");
  const quality = {
    original: input.length,
    cleaned: 0,
    duplicates: 0,
    missingLatency: 0,
    invalidCosts: 0,
    conflicts: 0,
    invalid: 0,
    missing: [] as string[],
  };
  const seen = new Set<string>(),
    groups = new Map<string, Usage[]>(),
    rows: Usage[] = [];
  const dates: string[] = [];
  for (const r of input) {
    if (!valid(r)) {
      quality.invalid++;
      continue;
    }
    dates.push(r.date);
    const { date, service, region, requests, errors, p95_ms, cost_usd } = r;
    const key = JSON.stringify([
      date,
      service,
      region,
      requests,
      errors,
      p95_ms,
      cost_usd,
    ]);
    if (seen.has(key)) {
      quality.duplicates++;
      continue;
    }
    seen.add(key);
    const group = JSON.stringify([
      date,
      service.trim().toLowerCase(),
      region.trim(),
    ]);
    if (!groups.has(group)) groups.set(group, []);
    groups
      .get(group)!
      .push({ date, service, region, requests, errors, p95_ms, cost_usd });
  }
  for (const group of groups.values()) {
    const service = group[0].service.trim().toLowerCase();
    const candidates =
      group.length === 1 ? group : group.filter((r) => r.service === service);
    quality.conflicts += group.length - Number(candidates.length === 1);
    if (candidates.length !== 1) continue;
    const r = candidates[0];
    if (r.p95_ms === null) quality.missingLatency++;
    if (r.cost_usd !== null && r.cost_usd < 0) {
      quality.invalidCosts++;
      r.cost_usd = null;
    }
    rows.push({ ...r, service, region: r.region.trim() });
  }
  rows.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.service.localeCompare(b.service),
  );
  quality.cleaned = rows.length;
  dates.sort();
  const range = { start: dates[0] ?? "", end: dates.at(-1) ?? "" };
  const present = new Set(rows.map((r) => r.date + " " + r.service));
  for (let d = range.start; d && d <= range.end; d = offset(d, 1)) {
    for (const s of roster)
      if (!present.has(d + " " + s)) quality.missing.push(d + " " + s);
    if (d === range.end) break;
  }
  return { rows, quality, range };
}
