import { readdirSync } from "node:fs";
import { guides } from "@/lib/command/help/registry";
import { readTools, approvalTools, actionTools } from "@/lib/mcp/http/professional-server";
// A source inventory, not an authorisation rule or a claim about runtime reachability.
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import ts from "typescript";

function traceProfessionalPages(pages: string[]) {
  const visited = new Set<string>();
  const actions = new Map<string, Set<string>>();
  const endpoints = new Set<string>();
  const resolved = new Map<string, string | undefined>();
  function visit(file: string) {
    if (visited.has(file)) return;
    visited.add(file);
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(/['"\x60](\/api\/[A-Za-z0-9.\-_/[\]]+)/g)) endpoints.add(match[1]);
    const imports = ts.preProcessFile(source, true, true).importedFiles;
    for (const imp of imports) {
      const key = imp.fileName.startsWith("@/") ? imp.fileName.slice(2)
        : imp.fileName.startsWith(".") ? posix.join(posix.dirname(file), imp.fileName) : "";
      if (!key || key.startsWith("app/api/") || key.includes("/dev/")) continue;
      if (!resolved.has(key)) resolved.set(key, [".ts", ".tsx", "/index.ts", "/index.tsx"]
        .map(ext => key + ext).find(path => existsSync(path)));
      const target = resolved.get(key);
      if (!target) continue;
      if (!target.startsWith("app/actions/")) {
        visit(target);
        continue;
      }
      const moduleName = target.slice("app/actions/".length, -3);
      if (!actions.has(moduleName)) actions.set(moduleName, new Set());
      const names = actions.get(moduleName)!;
      const spec = source.slice(0, imp.pos).match(/(?:import|export)\s*\{([^}]+)\}\s*from\s*['"]?$/);
      if (spec) {
        for (const symbol of spec[1].split(",")) {
          const imported = symbol.trim().match(/^[\w$]+/)?.[0];
          if (imported && imported !== "type") names.add(imported);
        }
      } else names.add("*");
    }
  }
  pages.forEach(visit);
  return {
    visited: visited.size,
    actions: [...actions.keys()].sort().map(key => [key, [...actions.get(key)!].sort().join(" ")]),
    endpoints: [...endpoints].sort(),
  };
}

const review = readFileSync("docs/active/connected-intelligence/62-professional-workflows.md", "utf8").replace(/\r/g, "");
const split = (section: string) => section.split("\n").filter(line => line.startsWith("| ")).slice(2)
  .map(line => line.slice(2, -2).split(" | "));

it("tracks each distinct guide, each registered tool and separate verification columns", () => {
  const table = split(review.split("## Guide checklist")[1].split("## Additional")[0]);
  expect(table.map(row => row[0]).sort()).toEqual(guides.map(g => g.id).sort());
  const names = new Set<string>();
  for (const row of table) {
    expect(row).toHaveLength(8);
    expect(row[2]).toMatch(/^[DPGT]$/);
    for (const tool of row[3].matchAll(/\x60(\w+)\x60/g)) names.add(tool[1]);
  }
  expect([...names].sort()).toEqual([...readTools, ...approvalTools, ...actionTools].sort());
  for (const state of "DPGT") {
    const summary = review.split("\n").find(line => line.startsWith("| " + state + " · "));
    expect(summary).toContain(" | " + table.filter(row => row[2] === state).length + " |");
  }
});

it("flags new professional routes, action imports and API prefixes for review", () => {
  const pages = (readdirSync("app", { recursive: true }) as string[])
    .map(file => "app/" + file.replace(/\\/g, "/"))
    .filter(file => /^app\/(?:\(.*?\)\/)?agent\//.test(file) && /\/(page|layout)\.tsx$/.test(file)
      && !/\/(?:dev|polish|audit|[^/]*preview)\//.test(file)).sort();
  const paths = [...review.matchAll(/^- \x60([^\x60]+)\x60$/gm)].map(m => m[1]);
  expect(pages).toEqual(paths.filter(p => p.startsWith("app/")).sort());
  const trace = traceProfessionalPages(pages);
  const modules = split(review.split("Server action references by module")[1].split("</details>")[0]);
  expect(trace.actions).toEqual(modules.map(([link, symbols]) => [link.slice(1, link.indexOf("]")), symbols.slice(1, -1)]));
  expect(trace.endpoints).toEqual(paths.filter(p => p.startsWith("/api/")));
});
