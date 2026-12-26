import { readFileSync } from "node:fs";
import { workflowId, guides, roles, visibleParts, destination, validCopy } from "../registry";

const sql = readFileSync("prisma/migrations/20261226101500_command_help_library/migration.sql","utf8");
const baseline = readFileSync("prisma/migrations/20261226093000_command_help_pilot/migration.sql","utf8");
const rows = Array.from((baseline+sql).matchAll(/\('([^']+)',1,'draft','(\{.*?\})','.*?','d94e4ab8','([a-f0-9]{64})'\)/g));

test("each guide has one complete initial draft and recorded evidence", () => {
  expect(new Set(guides.map(g=>g.id)).size).toBe(guides.length);
  const outcomes = new Set(guides.map(workflowId));
  for(let n=1;n<=111;n++)expect(outcomes.has("W"+String(n).padStart(3,"0"))).toBe(true);
  expect(rows).toHaveLength(113);
  guides.forEach(g => {
    const row=rows.find(entry=>entry[1]===g.id);
    expect(g.evidence.length).toBeGreaterThan(0);
    const copy = row?JSON.parse(row[2]):Object.fromEntries(g.parts.map(p=>[p.key,p.label]));
    expect(validCopy(g,copy)).toBe(true);
    expect(validCopy(g,{...copy,answer:" "})).toBe(false);
    expect(validCopy(g,{...copy,unexpected:"text"})).toBe(false);
    for (const path of g.evidence) expect(readFileSync(path,"utf8").length).toBeGreaterThan(0);
  });
});

test("show role-specific file and template instructions", () => {
  const files = guides.find(g => g.id === "files.find")!;
  const templates = guides.find(g => g.id === "templates.share")!;
  for (const person of roles) {
    expect(visibleParts(files,person,"list").map(p=>p.key)).toEqual(["title","answer","filter",person,"retry"]);
    const business = person==="owner" || person==="member";
    const manage = person==="owner" || person==="director";
    expect(visibleParts(templates,person,"list").map(p=>p.key)).toEqual(["title","answer",business?"business":"agency",manage?"manage":"personal","retry"]);
    expect(destination(templates,person)).toBe(business?"/agent/settings/email-templates":"/agent/account/email-templates");
  }
});

test("only owners see Clients, with a single correct starting point", () => {
  const clients = guides.find(g => g.id === "clients.first")!;
  for(const variant of ["list","first"] as const){
    for(const person of roles) {
      const keys = visibleParts(clients,person,variant).map(p=>p.key);
      expect(keys).toEqual(person==="owner"?["title","answer",variant==="list"?"standard":"first","new","connect","retry"]:[]);
    }
  }
});
test("removal hides the whole answer and rollback restores it without changing permissions", () => {
  for(const g of guides) {
    for(const person of roles) expect(visibleParts(g,person,"first","removed")).toEqual([]);
  }
  const templates = guides.find(g => g.id === "templates.share")!;
  for(const person of ["director","owner"] as const) {
    expect(visibleParts(templates,person,"list","personal").map(p=>p.key)).not.toContain("manage");
    expect(visibleParts(templates,person,"list","current").map(p=>p.key)).toContain("manage");
  }
});
