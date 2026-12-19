import express, { ErrorRequestHandler } from "express";
import { readFileSync } from "node:fs";
import { clean, validDate } from "./clean";
import { dashboard, Filters, select } from "./analytics";
const app = express();
function load() {
  try {
    return clean(
      JSON.parse(
        readFileSync("service-usage.json", "utf8").replace(/^\uFEFF/, ""),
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
    res
      .status(503)
      .json({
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
      res
        .status(400)
        .json({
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
const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Unexpected server error" });
};
app.use(handleError);
app.listen(3000, () =>
  console.log("ServicePulse API on http://localhost:3000"),
);
