// Posts how many Playwright tests were flaky to the job summary.
//
// CI retries a failed test twice (playwright.config.ts). A test that fails and
// then passes is green, and nobody sees that it failed unless they open the
// HTML report. This reads Playwright's JSON report and lists those tests in
// the summary, with a warning on each one, so a test going flaky gets noticed
// before it hides a real failure. It never fails the job. Turning on
// `failOnFlakyTests` is the next step, once the count stays at zero
// (DECISIONS 297).
//
//   node flaky-summary.mjs <report.json> <heading>
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const [, , reportPath = "playwright-results.json", heading = "Playwright"] = process.argv;

if (!existsSync(reportPath)) {
  console.log(`No Playwright report at ${reportPath}; nothing to summarise.`);
  process.exit(0);
}

const report = JSON.parse(readFileSync(reportPath, "utf8"));

/** Every spec in the report, with the titles of the describe blocks it sits in. */
function* specsOf(suites, path = []) {
  for (const suite of suites ?? []) {
    const here = suite.title ? [...path, suite.title] : path;
    for (const spec of suite.specs ?? []) yield { spec, path: here };
    yield* specsOf(suite.suites, here);
  }
}

// Spec files are relative to the test directory. Annotations want them
// relative to the repository, which is where the job runs from.
const testDir = report.config?.rootDir ?? process.cwd();
const repoRoot = process.env.GITHUB_WORKSPACE ?? process.cwd();
const fromRepo = (file) => relative(repoRoot, join(testDir, file));

const flaky = [];
for (const { spec, path } of specsOf(report.suites)) {
  if ((spec.tests ?? []).some((test) => test.status === "flaky")) {
    flaky.push({
      title: [...path, spec.title].join(" › "),
      file: fromRepo(spec.file),
      line: spec.line,
    });
  }
}

const stats = report.stats ?? {};
const lines = [
  `### ${heading}: ${String(flaky.length)} flaky`,
  "",
  `${String(stats.expected ?? 0)} passed, ${String(stats.unexpected ?? 0)} failed, ` +
    `${String(stats.flaky ?? flaky.length)} flaky (failed, then passed on a retry), ` +
    `${String(stats.skipped ?? 0)} skipped.`,
  "",
  ...flaky.map((test) => `- \`${test.file}:${String(test.line)}\` ${test.title}`),
  "",
];

if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join("\n")}\n`);
}
for (const test of flaky) {
  console.log(
    `::warning file=${test.file},line=${String(test.line)}::Flaky: ${test.title}`,
  );
}
console.log(lines.join("\n"));
