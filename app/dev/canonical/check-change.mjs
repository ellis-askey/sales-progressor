import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const featureRoots = [
  "components/analytics/", "components/automated-emails/", "components/chain/",
  "components/comms/", "components/completions/", "components/enquiries/",
  "components/hub/", "components/reminders/", "components/todos/",
  "components/transactions/", "components/layout/futureglass/", "components/ui/",
  "app/dev/components/align/hub/", "app/agent/styles/",
];
const sharedStyles = new Set(["app/globals.css"]);

export function scopedPaths(paths, index) {
  const entries = Object.values(index);
  const routes = entries.flatMap(entry => entry.composition ? [entry.composition.page] : []);
  const sources = new Set(entries.flatMap(entry =>
    [entry.source, entry.composition?.consumer, entry.composition?.renderedIn].filter(Boolean)));
  return [...new Set(paths)].filter(path => /\.(tsx|css)$/.test(path) &&
    (sources.has(path) || sharedStyles.has(path) ||
      featureRoots.some(root => path.startsWith(root)) ||
      routes.some(route => path.startsWith(`app${route}/`)))).sort();
}

export function reconciliationErrors(paths, body, index) {
  const required = scopedPaths(paths, index);
  if (!required.length) return [];
  const section = body.match(/^## Canonical reconciliation\s*\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/m)?.[1] ?? "";
  const entries = section.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/).filter(line => line.trim().startsWith("- "));
  const covered = new Set();
  const errors = [];
  for (const line of entries) {
    const [mode, id, fileList, reason, ...extra] = line.trim().slice(2).split("|").map(value => value.trim());
    const registered = Object.hasOwn(index, id ?? "") && index[id].gallery;
    if (!reason || !fileList || extra.length ||
      !(mode === "local" ? id === "-" : (mode === "shared" || mode === "specimen") && registered)) {
      errors.push(`Invalid Canonical declaration: ${line.trim()}`);
      continue;
    }
    for (const path of fileList.split(",").map(value => value.trim().replace(/^`|`$/g, ""))) {
      covered.add(path);
    }
  }
  for (const path of required) {
    if (!covered.has(path)) errors.push(`Missing Canonical reconciliation for ${path}`);
  }
  return errors;
}

function readIndex() {
  const source = readFileSync(new URL("./discovery.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const exports = {};
  new Function("exports", outputText)(exports);
  return exports.CANONICAL_INDEX;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [base, head] = process.argv.slice(2);
  if (!base || !head) throw new Error("Pass the pull request base and head revisions.");
  const paths = execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", base, head, "--"], { encoding: "utf8" })
    .split("\0").filter(Boolean);
  const errors = reconciliationErrors(paths, process.env.CANONICAL_PR_BODY ?? "", readIndex());
  if (errors.length) {
    for (const error of errors) console.error(error);
    console.error("Add the affected paths under Canonical reconciliation using the pull-request template.");
    process.exitCode = 1;
  } else {
    console.log("Canonical reconciliation declarations checked.");
  }
}
