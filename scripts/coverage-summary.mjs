// Posts each package's test coverage to the job summary.
//
// Report-only (DECISIONS 298). There is no threshold and nothing fails on it.
// The numbers are there so a change that drops a package's coverage shows up
// in review, and the HTML report is uploaded as an artifact to see which lines.
//
//   node scripts/coverage-summary.mjs
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PACKAGES = [
  "apps/api",
  "apps/webapp",
  "packages/api-client",
  "packages/contracts",
  "packages/database",
  "packages/ui",
];

const pct = (metric) => `${metric.pct.toFixed(1)}%`;

const rows = [];
for (const dir of PACKAGES) {
  const file = join(dir, "coverage", "coverage-summary.json");
  if (!existsSync(file)) continue;
  const { total } = JSON.parse(readFileSync(file, "utf8"));
  rows.push(
    `| \`${dir}\` | ${pct(total.lines)} | ${pct(total.branches)} | ${pct(total.functions)} |`,
  );
}

const lines = [
  "### Test coverage (report only)",
  "",
  ...(rows.length === 0
    ? ["No coverage was written."]
    : [
        "| Package | Lines | Branches | Functions |",
        "| --- | --- | --- | --- |",
        ...rows,
      ]),
  "",
];

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
}
console.log(lines.join("\n"));
