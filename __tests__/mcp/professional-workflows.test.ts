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
        if (target !== "app/agent/help/actions.ts") continue;
      }
      const moduleName = target === "app/agent/help/actions.ts" ? "help (page)" : target.slice("app/actions/".length, -3);
      if (!actions.has(moduleName)) actions.set(moduleName, new Set());
      const names = actions.get(moduleName)!;
      const before = source.slice(0, imp.pos);
      if (/import\s+type\s*\{[^}]+\}\s*from\s*['"]?$/.test(before)) continue;
      const named = before.match(/(?:import|export)\s*\{([^}]+)\}\s*from\s*['"]?$/)
        ?? before.match(/const\s*\{([^}]+)\}\s*=\s*await\s+import\(\s*['"]?$/);
      if (named) {
        for (const symbol of named[1].split(",")) {
          const imported = symbol.trim().match(/^[\w$]+/)?.[0];
          if (imported && imported !== "type") names.add(imported);
        }
      } else {
        const namespace = before.match(/import\s*\*\s*as\s+(\w+)\s*from\s*['"]?$/)?.[1];
        if (namespace) {
          for (const hit of source.matchAll(/\b(\w+)\.(\w+)/g)) {
            if (hit[1] === namespace) names.add(hit[2]);
          }
        } else if (!/\bimport\s*\(\s*['"]?$/.test(before) || /await\s+import\(\s*['"]?$/.test(before)) {
          names.add("*"); // Unknown reference must be reconciled.
        }
      }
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
  const evidenced = (column: number) => table.filter(row => row[column] !== "—").length;
  expect(review).toContain("some local evidence on " + evidenced(5) + " of " + table.length + " rows");
  expect(review).toContain("Verified in hosted Claude on " + evidenced(6) + " rows and in ChatGPT on " + evidenced(7) + " rows.");
  const names = new Set<string>();
  for (const row of table) {
    expect(row).toHaveLength(8);
    expect(row[2]).toMatch(/^[DPGTX]$/);
    for (const tool of row[3].matchAll(/\x60(\w+)\x60/g)) names.add(tool[1]);
  }
  expect([...names].sort()).toEqual([...readTools, ...approvalTools, ...actionTools].sort());
  expect([...names].some(tool => /whatsapp/i.test(tool))).toBe(false);
  expect(table.find(row => row[0] === "help.w035")?.slice(2, 4)).toEqual(["X","—"]);
  for (const state of "DPGTX") {
    const summary = review.split("\n").find(line => line.startsWith("| " + state + " · "));
    expect(summary).toContain(" | " + table.filter(row => row[2] === state).length + " |");
  }
});

it("keeps the local coverage percentage, handoffs and evidence links in step with the checklist", () => {
  const table = split(review.split("## Guide checklist")[1].split("## Additional")[0]);
  const count = (s: string) => table.filter(row=>row[2]===s).length;
  const direct = count("D"), active = table.length-count("X"), chat = active-count("T");
  expect(review).toContain(`**${Math.round(direct*100/chat)}%** of the ${chat} chat workflows`);
  expect(review).toContain(`${direct} of ${active} active workflows (${(direct*100/active).toFixed(1)}%)`);
  const headings = new Set([...review.matchAll(/^#+ (.+)$/gm)].map(m=>
    m[1].toLowerCase().replace(/[^a-z0-9 -]/g,"").replaceAll(" ","-")));
  for (const row of table) {
    const links = [...row[5].matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1]);
    if (row[2]==="D") expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      if (link.startsWith("#")) expect(headings).toContain(link.slice(1));
      else expect(existsSync(posix.join("docs/active/connected-intelligence",link.split("#")[0]))).toBe(true);
    }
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
  const names = (cell: string) => [...cell.matchAll(/\x60(\w+)\x60/g)].map(hit => hit[1]);
  const tools = new Set([...readTools, ...approvalTools, ...actionTools]);
  const taskModule = modules.find(([link]) => link.startsWith("[manual-tasks]"));
  expect(names(taskModule?.[5] ?? "")).toEqual(["dismissPossiblePromiseAction", "promotePossiblePromiseAction"]);
  expect(trace.actions).toEqual(modules.map(([link, related, missing, handoff, counterparts, excluded = ""]) => {
    expect(names(counterparts).length > 0).toBe(names(related).length > 0);
    for (const tool of names(counterparts)) expect(tools.has(tool)).toBe(true);
    return [link.slice(1, link.indexOf("]")), [related, missing, handoff, excluded].flatMap(names).sort().join(" ")];
  }));
  expect(trace.endpoints).toEqual(paths.filter(p => p.startsWith("/api/")));

  // Literal prefixes also lead to nested or parameterised routes. Do not
  // assume every sibling route is reachable or a distinct business outcome.
  const handlers = (readdirSync("app/api", { recursive: true }) as string[])
    .map(file => "/api/" + file.replace(/\\/g, "/")).filter(file => file.endsWith("/route.ts"))
    .map(file => file.slice(0, -"/route.ts".length))
    .filter(path => trace.endpoints.some(prefix => path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : prefix + "/")))
    .sort();
  const actual = handlers.flatMap(path => {
    const src = readFileSync("app" + path + "/route.ts", "utf8");
    const methods = [...src.matchAll(/export\s+(?:async\s+function\s+|const\s+|\{[^}]*as\s+)(GET|POST|PATCH|DELETE|PUT|OPTIONS|HEAD)\b/g)]
      .map(m => m[1]).sort();
    expect(methods.length).toBeGreaterThan(0);
    return methods.map(method => method + " " + path);
  });
  const routes = split(review.split("API method review")[1].split("</details>")[0]);
  expect(routes.map(([route]) => route.slice(1, -1))).toEqual(actual);
  for (const [, state, equivalent] of routes) {
    expect(state).toMatch(/^[RGHX]$/);
    expect(names(equivalent).length > 0).toBe(state === "R");
    for (const tool of names(equivalent)) expect(tools.has(tool)).toBe(true);
  }
  const totals = split(review.split("## Implementation review")[1].split("<details>")[0]);
  for (const [i, state] of [..."RGHX"].entries()) {
    expect(totals[i]).toEqual([state,
      String(modules.flatMap(row => names(row[i === 3 ? 5 : i + 1] ?? "")).length),
      String(routes.filter(row => row[1] === state).length)]);
  }
});
