import { clean } from "./clean";
import { dashboard, metrics } from "./analytics";
const row = {
  date: "2026-01-01",
  service: "demo",
  region: "west",
  requests: 100,
  errors: 1,
  p95_ms: 20,
  cost_usd: 1,
};
test("removes duplicates", () => {
  expect(clean([row, { ...row }]).quality.duplicates).toBe(1);
});
test("missing latency remains null and is skipped", () => {
  const { rows } = clean([{ ...row, p95_ms: null }]);
  expect(rows[0].p95_ms).toBeNull();
  expect(metrics([...rows, row]).latency).toBe(20);
});
test("invalid charge preserves traffic", () => {
  expect(metrics(clean([{ ...row, cost_usd: -1 }]).rows)).toMatchObject({
    cost: null,
    requests: 100,
    errors: 1,
  });
});
test("weights by volume", () => {
  expect(metrics([row, { ...row, requests: 900 }]).errorRate).toBe(0.2);
});
test("canonical wins regardless of order", () => {
  const data = clean([{ ...row, service: " Demo ", requests: 200 }, row]);
  expect(data.rows).toEqual([row]);
  expect(data.quality.conflicts).toBe(1);
});
test("detects deterioration only with adequate history", () => {
  const data = clean(
    Array.from({ length: 14 }, (_, i) => ({
      ...row,
      date: "2026-01-" + String(i + 1).padStart(2, "0"),
      errors: i < 7 ? 1 : 3,
      p95_ms: i < 7 ? 20 : 30,
    })),
  );
  expect(dashboard(data).insights[0]).toMatchObject({
    service: "demo",
    errorUp: true,
    latencyUp: true,
  });
  expect(dashboard(data, { startDate: "2026-01-02" }).insights).toEqual([]);
});
test("invalid rows and zero traffic", () => {
  expect(
    clean([
      {},
      { ...row, date: "2026-02-29" },
      { ...row, errors: 101 },
      { ...row, p95_ms: -1 },
    ]).quality.invalid,
  ).toBe(4);
  expect(metrics([{ ...row, requests: 0, errors: 0 }]).errorRate).toBeNull();
});
test("October snapshot", () => {
  const report = dashboard(clean(require("../service-usage.json")));
  expect(report.services).toHaveLength(8);
  expect(report.daily).toHaveLength(30);
  expect(report.quality.missing).toEqual(["2026-10-19 web-gateway"]);
  expect(report.insights[0].service).toBe("search");
});
