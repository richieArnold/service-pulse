const fs = require("node:fs");
if (
  !fs.existsSync("node_modules/.package-lock.json") ||
  !fs.existsSync("node_modules/concurrently")
) {
  require("node:child_process").execFileSync(
    process.execPath,
    [process.env.npm_execpath, "ci", "--no-audit", "--no-fund"],
    { stdio: "inherit" },
  );
}
