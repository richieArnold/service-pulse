import React, { useState, useEffect } from "react";
import {
  Activity,
  CalendarDays,
  RotateCcw,
  TriangleAlert,
  Layers,
  ChartNoAxesCombined,
  DollarSign,
} from "lucide-react";
import {
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { Dashboard } from "../server/analytics";
const number = (v: number | null) =>
  v == null ? "N/A" : v.toLocaleString("en-US", { maximumFractionDigits: 1 });
const pct = (v: number | null) => (v == null ? "N/A" : v.toFixed(2) + "%");
const money = (v: number | null) =>
  v == null
    ? "N/A"
    : v.toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
async function get<T>(url: string, signal: AbortSignal): Promise<T> {
  const r = await fetch("/api/" + url, { signal });
  if (!r.ok) throw Error("Request failed");
  return r.json();
}
export default function App() {
  const [names, setNames] = useState<string[]>([]),
    [range, setRange] = useState({ start: "", end: "" }),
    [service, setService] = useState(""),
    [startDate, setStart] = useState(""),
    [endDate, setEnd] = useState(""),
    [query, setQuery] = useState(""),
    [data, setData] = useState<Dashboard>(),
    [failed, setFailed] = useState(false),
    [retry, setRetry] = useState(0);
  const invalid = (startDate || range.start) > (endDate || range.end);
  useEffect(() => {
    setData(undefined);
    setFailed(false);
    if (invalid) return;
    const c = new AbortController(),
      params = new URLSearchParams();
    Object.entries({ service, startDate, endDate }).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    Promise.all([
      get<string[]>("services", c.signal),
      get<Dashboard>("dashboard?" + params, c.signal),
    ])
      .then(([n, d]) => {
        if (!c.signal.aborted) {
          setNames(n);
          setRange(d.range);
          setData(d);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) setFailed(true);
      });
    return () => c.abort();
  }, [service, startDate, endDate, retry, invalid]);
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="wrap flex flex-wrap gap-3 justify-between items-center py-4">
          <strong className="flex gap-2 items-center text-xl tracking-tight">
            <Activity
              className="bg-blue-600 rounded-lg text-white p-1.5"
              size={34}
            />
            ServicePulse
          </strong>
          {range.start && (
            <span className="flex items-center gap-2 text-xs text-slate-600">
              <CalendarDays size={16} />
              {day(range.start)} – {day(range.end)}, {range.end.slice(0, 4)}
            </span>
          )}
        </div>
      </header>
      <main className="wrap py-7 space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl tracking-tight font-semibold">
            Service Operations Dashboard
          </h1>
          <p>Monitor traffic, reliability and spend across your services.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] gap-3 items-end">
          <label>
            Service
            <select
              value={service}
              onChange={(e) => setService(e.target.value)}
            >
              <option value="">All services</option>
              {names.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Start date
            <input
              type="date"
              value={startDate || range.start}
              onChange={(e) => setStart(e.target.value)}
            />
          </label>
          <label>
            End date
            <input
              type="date"
              value={endDate || range.end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </label>
          <button
            className="flex items-center justify-center gap-2"
            onClick={() => {
              setService("");
              setStart("");
              setEnd("");
              setQuery("");
              setRetry(retry + 1);
            }}
          >
            <RotateCcw size={15} />
            Reset filters
          </button>
        </div>
        {invalid ? (
          <p role="alert">Start date must precede or equal end date.</p>
        ) : failed ? (
          <section role="alert">
            Unable to load service data.{" "}
            <button onClick={() => setRetry(retry + 1)}>Retry</button>
          </section>
        ) : !data ? (
          <section role="status">Loading service data…</section>
        ) : !data.services.length ? (
          <section>No usage records match these filters.</section>
        ) : (
          <Results d={data} q={query} change={setQuery} />
        )}
      </main>
    </>
  );
}
function Results({
  d,
  q,
  change,
}: {
  d: Dashboard;
  q: string;
  change: (s: string) => void;
}) {
  const i = d.insights[0],
    s = d.summary,
    a = d.quality;
  const [sort, setSort] = useState<"" | "errorRate" | "latency" | "cost">("");
  const rows = d.services.filter((r) =>
    r.service.includes(q.trim().toLowerCase()),
  );
  if (sort) rows.sort((x, y) => (y[sort] ?? -1) - (x[sort] ?? -1));
  return (
    <>
      {i ? (
        <aside className="flex gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <TriangleAlert className="shrink-0 text-amber-700" />
          <div>
            <h2>{i.service} requires attention</h2>
            <div className="my-1 font-medium flex flex-wrap gap-x-6">
              {i.errorUp && (
                <span>
                  Error rate {pct(i.previous.errorRate)} →{" "}
                  {pct(i.recent.errorRate)}
                </span>
              )}
              {i.latencyUp && (
                <span>
                  Mean daily p95 latency {number(i.previous.latency)} →{" "}
                  {number(i.recent.latency)} ms
                </span>
              )}
            </div>
            Seven days from {day(i.start)} vs. {day(i.mid)} – {day(i.end)}.
            Review recent deployments and dependency logs.
          </div>
        </aside>
      ) : (
        <section>
          No deterioration flagged. Comparisons require two seven-day periods
          with sufficient data.
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-3">
        {(
          [
            ["Total requests", number(s.requests), Layers],
            ["Overall error rate", pct(s.errorRate), ChartNoAxesCombined],
            ["Total valid reported cost", money(s.cost), DollarSign],
          ] as const
        ).map(([label, value, Icon]) => (
          <section key={label}>
            <Icon
              className="float-right rounded-lg bg-blue-50 text-blue-600 p-2"
              size={36}
            />
            <p>{label}</p>
            <strong className="text-3xl tracking-tight">{value}</strong>
            {Icon === DollarSign && (
              <p className="text-xs">USD · Reported costs may be incomplete</p>
            )}
          </section>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        {(["requests", "errorRate"] as const).map((k) => {
          const volume = k === "requests",
            color = volume ? "#2563eb" : "#7948dc";
          return (
            <section key={k} className="min-w-0">
              <h2 className="mb-5">
                {volume ? "Daily request volume" : "Daily weighted error rate"}
              </h2>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={d.daily} margin={{ right: 18 }}>
                  <defs>
                    <linearGradient id={k} x1="0" y1="0" x2="0" y2="1">
                      <stop stopColor={color} stopOpacity={0.22} />
                      <stop
                        offset="100%"
                        stopColor={color}
                        stopOpacity={0.01}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="4 4"
                    stroke="#dbe3ef"
                  />
                  <XAxis
                    dataKey="date"
                    tickFormatter={day}
                    minTickGap={24}
                    tickMargin={10}
                  />
                  <YAxis
                    tickFormatter={(v) =>
                      volume
                        ? Intl.NumberFormat("en-US", {
                            notation: "compact",
                          }).format(v)
                        : v + "%"
                    }
                  />
                  <Tooltip
                    labelFormatter={(v) => day(String(v))}
                    formatter={(v) =>
                      volume ? number(Number(v)) : pct(Number(v))
                    }
                  />
                  <Area
                    name={volume ? "Requests" : "Error rate"}
                    dataKey={k}
                    stroke={color}
                    strokeWidth={2.5}
                    fill={"url(#" + k + ")"}
                    dot={d.daily.length === 1}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </section>
          );
        })}
      </div>
      <section>
        <div className="flex flex-wrap gap-3 justify-between items-center mb-4">
          <h2 className="mr-auto">Service breakdown</h2>
          <select
            className="sm:max-w-44"
            aria-label="Sort by"
            value={sort}
            onChange={(e) => setSort(e.target.value as typeof sort)}
          >
            <option value="">Attention first</option>
            <option value="errorRate">Highest error rate</option>
            <option value="latency">Highest latency</option>
            <option value="cost">Highest cost</option>
          </select>
          <input
            className="sm:max-w-64"
            type="search"
            aria-label="Search services"
            placeholder="Search services"
            value={q}
            onChange={(e) => change(e.target.value)}
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead>
              <tr>
                {[
                  "Service",
                  "Region",
                  "Requests",
                  "Errors",
                  "Error rate",
                  "Mean daily p95 latency",
                  "Valid cost",
                  "Trend",
                ].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.service}>
                  <td className="font-semibold">{r.service}</td>
                  <td>{r.region}</td>
                  <td>{number(r.requests)}</td>
                  <td>{number(r.errors)}</td>
                  <td>{pct(r.errorRate)}</td>
                  <td>
                    {number(r.latency)}
                    {r.latency != null && " ms"}
                  </td>
                  <td>{money(r.cost)}</td>
                  <td>
                    {r.attention ? (
                      <strong className="text-amber-800 bg-amber-50 p-1">
                        Attention
                      </strong>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <p>No services match your search.</p>}
      </section>
      <details>
        <summary className="cursor-pointer font-semibold">
          Data quality · {a.cleaned} of {a.original} source rows retained
        </summary>
        <p>
          Removed {a.duplicates} exact duplicates and {a.invalid} invalid
          records. Excluded {a.conflicts} conflicting rows, preferring canonical
          lowercase names without reassigning services.
        </p>
        <p>
          Excluded {a.missingLatency} missing latency readings from means and{" "}
          {a.invalidCosts} invalid charges from spend. Negative costs are
          assumed invalid.
        </p>
        <p>Missing service days · {a.missing.join(", ") || "None"}</p>
      </details>
    </>
  );
}
