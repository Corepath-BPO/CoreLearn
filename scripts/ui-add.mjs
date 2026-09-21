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
  ArrowUpDown: "ArrowsDownUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ArrowUp: "ArrowUp",
  Bell: "Bell",
  Calendar: "CalendarBlank",
  Check: "Check",
  CheckCircle: "CheckCircle",
  CircleCheck: "CheckCircle",
  CircleX: "XCircle",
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
  OctagonX: "XCircle",
  PanelLeft: "SidebarSimple",
  Pause: "Pause",
  Play: "Play",
  Plus: "Plus",
  Search: "MagnifyingGlass",
  Settings: "Gear",
  Star: "Star",
  Trash: "Trash",
  Trash2: "Trash",
  TriangleAlert: "Warning",
  Upload: "UploadSimple",
  User: "User",
  Users: "Users",
  X: "X",
  XCircle: "XCircle",
};

const LUCIDE_IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']lucide-react["'];?/g;

/**
 * shadcn emits Tailwind's stock radius and shadow scale. CoreLearn replaces
 * both: radius follows a three-step hierarchy, and only two tinted elevations
 * exist — the rest are cleared from the theme, so a stock `shadow-sm` renders
 * nothing at all. Normalising here means a freshly added component lands
 * on-system instead of needing to be hand-tuned afterwards.
 */
const OVERLAY_SURFACES = new Set([
  "alert-dialog.tsx",
  "command.tsx",
  "context-menu.tsx",
  "dialog.tsx",
  "drawer.tsx",
  "dropdown-menu.tsx",
  "hover-card.tsx",
  "menubar.tsx",
  "popover.tsx",
  "select.tsx",
  "sheet.tsx",
  "tooltip.tsx",
]);

const SHADOW_MAP = {
  "2xs": "raised",
  xs: "raised",
  sm: "raised",
  md: "overlay",
  lg: "overlay",
  xl: "overlay",
  "2xl": "overlay",
};

const RADIUS_PATTERN =
  /\brounded(-(?:t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee))?-(sm|md|lg|xl)\b/g;
const SHADOW_PATTERN = /\bshadow-(2xs|xs|sm|md|lg|xl|2xl)\b/g;

function normalizeScale(file, source) {
  const isOverlay = OVERLAY_SURFACES.has(file.split(/[\\/]/).pop() ?? "");

  return source
    .replace(RADIUS_PATTERN, (_match, side, step) => {
      const target =
        step === "sm"
          ? "control"
          : step === "md"
            ? isOverlay
              ? "card"
              : "control"
            : step === "lg"
              ? "card"
              : "hero";
      return `rounded${side ?? ""}-${target}`;
    })
    .replace(SHADOW_PATTERN, (_match, step) => `shadow-${SHADOW_MAP[step]}`);
}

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

  const withIcons = before.replace(LUCIDE_IMPORT, (full, names) => {
    const parsed = names
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean)
      .map((specifier) => {
        const [imported, local] = specifier.split(/\s+as\s+/).map((s) => s.trim());
        const localName = local ?? imported;
        const phosphor = ICON_MAP[imported.replace(/Icon$/, "")];
        return { imported, localName, phosphor };
      });

    const missing = parsed.filter((p) => !p.phosphor);
    if (missing.length > 0) {
      // Rewriting only the icons we know would point the rest at a Phosphor
      // module that does not export them. Leave the import working and report.
      unmapped.push(...missing.map((p) => p.imported));
      return full;
    }

    const specifiers = parsed.map(({ phosphor, localName }) =>
      phosphor === localName ? phosphor : `${phosphor} as ${localName}`,
    );
    return `import { ${specifiers.join(", ")} } from "${PHOSPHOR_MODULE}";`;
  });

  const after = normalizeScale(file, withIcons);
  if (after !== before) writeFileSync(file, after, "utf8");
  return { changed: after !== before, unmapped };
}

const args = process.argv.slice(2);
const fixOnly = args.includes("--fix-only");
const components = args.filter((a) => !a.startsWith("--"));

if (!fixOnly && components.length === 0) {
  console.error("Usage: pnpm ui:add <component> [...components]");
  console.error(
    "       pnpm ui:add --fix-only   (re-run the rewrite after editing ICON_MAP)",
  );
  process.exit(1);
}

const invalid = components.filter((name) => !/^[a-z0-9-]+$/.test(name));
if (invalid.length > 0) {
  console.error(`Not valid component names: ${invalid.join(", ")}`);
  process.exit(1);
}

if (!fixOnly) {
  // The CLI prompts before overwriting an existing file, and that prompt is
  // load-bearing: components get hand-tuned onto the CoreLearn radius and
  // shadow scale after they are added, and answering yes discards that.
  const command = ["pnpm", "dlx", "shadcn@latest", "add", "--yes", ...components].join(
    " ",
  );
  const add = spawnSync(command, { cwd: UI_PACKAGE, stdio: "inherit", shell: true });
  if (add.status !== 0) process.exit(add.status ?? 1);
}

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
