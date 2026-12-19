import { resolve } from "node:path";
import express, { ErrorRequestHandler } from "express";
import { readFileSync } from "node:fs";
import { clean, validDate } from "./clean";
import { dashboard, Filters, select } from "./analytics";
const app = express();
function load() {
  try {
    return clean(
      JSON.parse(
        readFileSync(
          resolve(__dirname, "../service-usage.json"),
          "utf8",
        ).replace(/^\uFEFF/, ""),
      ),
    );
  } catch (error) {
    console.error("Cannot load service-usage.json", error);
    return null;
  }
}
const data = load();
const names = [...new Set(data?.rows.map((r) => r.service))].sort();
app.use("/api", (_req, res, next) => {
  if (!data)
    res.status(503).json({
      error: "Usage data unavailable. Check service-usage.json and restart.",
    });
  else next();
});
app.get("/api/health", (_, res) => {
  res.json({ status: "ok" });
});
app.get("/api/services", (_, res) => {
  res.json(names);
});
app.get(["/api/dashboard", "/api/usage"], (req, res) => {
  const filters: Filters = {};
  for (const [key, value] of Object.entries(req.query)) {
    if (typeof value === "string" && key === "service" && names.includes(value))
      filters.service = value;
    else if (
      typeof value === "string" &&
      (key === "startDate" || key === "endDate") &&
      validDate(value)
    )
      filters[key] = value;
    else {
      res.status(400).json({
        error:
          "Unknown or invalid parameter: " +
          key +
          ". Use a listed service and YYYY-MM-DD dates.",
      });
      return;
    }
  }
  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    res
      .status(400)
      .json({ error: "Start date must precede or equal end date" });
    return;
  }
  res.json(
    req.path.endsWith("usage")
      ? select(data!.rows, filters)
      : dashboard(data!, filters),
  );
});
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found" });
});

const production = process.argv.includes("--production");
if (production) {
  const frontend = resolve(__dirname, "../client/dist");
  app.use(express.static(frontend));
  app.get("/{*path}", (req, res, next) => {
    if (!req.accepts("html") || req.path.startsWith("/assets/")) return next();
    res.sendFile(resolve(frontend, "index.html"));
  });
}
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Unexpected server error" });
};
app.use(handleError);
const port = Number(process.env.PORT || 3000);
const host = production ? "0.0.0.0" : "localhost";
app.listen(port, host, () =>
  console.log("ServicePulse listening on", host, port),
);
