#!/usr/bin/env node
/**
 * Adds a shadcn component to packages/ui, then rewrites its lucide imports to
 * Phosphor so the repo keeps exactly one icon family.
 *
 * Usage:  pnpm ui:add dialog dropdown-menu
 *
 * The rewrite aliases each Phosphor icon back to the name shadcn used, so the
 * JSX in the generated component never has to be touched:
 *
 *   import { ChevronDownIcon } from "lucide-react"
 *   -> import { CaretDown as ChevronDownIcon } from "@phosphor-icons/react/dist/ssr"
 *
 * An unmapped icon is a hard failure rather than a silent lucide import left
 * behind — add it to ICON_MAP and re-run.
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const UI_PACKAGE = join(REPO_ROOT, "packages", "ui");
const COMPONENTS_DIR = join(UI_PACKAGE, "src", "components");
const PHOSPHOR_MODULE = "@phosphor-icons/react/dist/ssr";

/** lucide name (without a trailing `Icon`) -> Phosphor name. */
const ICON_MAP = {
  AlertCircle: "WarningCircle",
  AlertTriangle: "Warning",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ArrowUp: "ArrowUp",
  Bell: "Bell",
  Calendar: "CalendarBlank",
  Check: "Check",
  CheckCircle: "CheckCircle",
  CheckCircle2: "CheckCircle",
  ChevronDown: "CaretDown",
  ChevronLeft: "CaretLeft",
  ChevronRight: "CaretRight",
  ChevronUp: "CaretUp",
  ChevronsLeft: "CaretDoubleLeft",
  ChevronsRight: "CaretDoubleRight",
  ChevronsUpDown: "CaretUpDown",
  Circle: "Circle",
  Download: "DownloadSimple",
  Dot: "Circle",
  Ellipsis: "DotsThree",
  Eye: "Eye",
  EyeOff: "EyeSlash",
  File: "File",
  FileText: "FileText",
  GripVertical: "DotsSixVertical",
  Info: "Info",
  Loader2: "CircleNotch",
  LoaderCircle: "CircleNotch",
  LogOut: "SignOut",
  Minus: "Minus",
  MoreHorizontal: "DotsThree",
  MoreVertical: "DotsThreeVertical",
  PanelLeft: "SidebarSimple",
  Pause: "Pause",
  Play: "Play",
  Plus: "Plus",
  Search: "MagnifyingGlass",
  Settings: "Gear",
  Star: "Star",
  Trash: "Trash",
  Trash2: "Trash",
  Upload: "UploadSimple",
  User: "User",
  Users: "Users",
  X: "X",
  XCircle: "XCircle",
};

const LUCIDE_IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["'];?/g;

function listTsxFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listTsxFiles(full));
    else if (entry.endsWith(".tsx") || entry.endsWith(".ts")) out.push(full);
  }
  return out;
}

/** @returns {{ changed: boolean, unmapped: string[] }} */
function rewrite(file) {
  const before = readFileSync(file, "utf8");
  const unmapped = [];

  const after = before.replace(LUCIDE_IMPORT, (_full, names) => {
    const specifiers = names
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((specifier) => {
        const [imported, local] = specifier.split(/\s+as\s+/).map((s) => s.trim());
        const localName = local ?? imported;
        const base = imported.replace(/Icon$/, "");
        const phosphor = ICON_MAP[base];
        if (!phosphor) {
          unmapped.push(imported);
          return specifier;
        }
        return phosphor === localName ? phosphor : `${phosphor} as ${localName}`;
      });

    return `import { ${specifiers.join(", ")} } from "${PHOSPHOR_MODULE}";`;
  });

  if (after !== before) writeFileSync(file, after, "utf8");
  return { changed: after !== before, unmapped };
}

const components = process.argv.slice(2);
if (components.length === 0) {
  console.error("Usage: pnpm ui:add <component> [...components]");
  process.exit(1);
}

const add = spawnSync(
  process.platform === "win32" ? "pnpm.cmd" : "pnpm",
  ["dlx", "shadcn@latest", "add", "--yes", ...components],
  { cwd: UI_PACKAGE, stdio: "inherit" },
);

if (add.status !== 0) process.exit(add.status ?? 1);

const problems = [];
let rewritten = 0;

for (const file of listTsxFiles(COMPONENTS_DIR)) {
  const { changed, unmapped } = rewrite(file);
  if (changed) rewritten += 1;
  if (unmapped.length > 0) problems.push({ file, unmapped });
}

console.log(`\nRewrote lucide imports in ${String(rewritten)} file(s).`);

if (problems.length > 0) {
  console.error("\nUnmapped icons — add them to ICON_MAP in scripts/ui-add.mjs:");
  for (const { file, unmapped } of problems) {
    console.error(`  ${file}: ${unmapped.join(", ")}`);
  }
  process.exit(1);
}
