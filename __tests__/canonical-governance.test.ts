/** @jest-environment node */
import { readFileSync, existsSync } from "node:fs";
import ts from "typescript";
import { clientExamples } from "@/app/dev/canonical/client-library";
import { sections as appointmentSections } from "@/app/dev/canonical/appointments/examples";
import { CANONICAL_INDEX } from "@/app/dev/canonical/discovery";
import { CANONICAL_RULES, CLAUSE_CLARIFICATIONS } from "@/app/dev/canonical/rules";
import { CANONICAL_AUTOMATED_CHECKS } from "@/app/dev/canonical/automated-checks";
import { PAGE_REVIEWS, SPECIMEN_REVIEWS, REQUIREMENTS, pageCompletion, reviewErrors, type Review, type Evidence } from "@/app/dev/canonical/acceptance-ledger";

function hasExport(source: string, name: string) {
  const file = ts.createSourceFile(source, readFileSync(source, "utf8"), ts.ScriptTarget.Latest, true);
  return file.statements.some((node) => {
    if (!ts.canHaveModifiers(node) || !ts.getModifiers(node)?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) return false;
    if (ts.isFunctionDeclaration(node)) return node.name?.text === name;
    return ts.isVariableStatement(node) && node.declarationList.declarations.some((declaration) => declaration.name.getText(file) === name);
  });
}

test("Canonical records have real exports, rule links and safe composition adapters", () => {
  const page = readFileSync("app/dev/canonical/page.tsx", "utf8");
  // Workspace previews are separate from the gallery. Client entries come from the library.
  const gallerySource = page.replace(/const workspacePreviews:Specimen\[\]=\[[\s\S]*?\];/, "");
  expect(gallerySource).toContain("clientExamples.filter");
  const renderedIds = [...gallerySource.matchAll(/\bid: "(hub-card-[^"]+|[^"]+)"/g)]
    .map((match) => match[1]).filter((id) => !["specimens", "components"].includes(id));
  renderedIds.push(...clientExamples.map(entry => entry.id));
  expect(gallerySource).toContain("appointmentSections.flatMap");
  renderedIds.push(...appointmentSections.flatMap(section => section.cards.map(card => card.id)));
  const gallery = Object.entries(CANONICAL_INDEX).filter(([, entry]) => entry.gallery).map(([id]) => id);
  expect(renderedIds.sort()).toEqual(gallery.sort());
  const ruleIds = CANONICAL_RULES.map(({ id }) => id);
  expect(ruleIds.every(Boolean)).toBe(true);
  expect(new Set(ruleIds).size).toBe(ruleIds.length);
  for (const rule of CANONICAL_RULES) {
    for (const id of [...rule.supersedes, ...CLAUSE_CLARIFICATIONS[rule.id] ?? []]) expect(ruleIds).toContain(id);
  }
  for (const [id, entry] of Object.entries(CANONICAL_INDEX)) {
    expect(hasExport(entry.source, entry.exportName)).toBe(true);
    expect(entry.variants.length).toBeGreaterThan(0);
    expect(entry.states.length).toBeGreaterThan(0);
    for (const rule of entry.ruleIds) expect(ruleIds).toContain(rule);
    for (const dep of entry.dependencies) {
      expect(dep).not.toBe(id);
      expect(CANONICAL_INDEX[dep]).toBeDefined();
    }
    if (entry.composition) {
      const { consumer, renderedIn, fixture } = entry.composition;
      expect(existsSync(consumer)).toBe(true);
      // Clients pages compose the renderer through the production workspace.
      let renderer = readFileSync(renderedIn, "utf8");
      if (id === "account-sending-address") {
        expect(renderer).toContain("<SendingAddressesSection");
        expect(consumer).toBe("components/verified-emails/SendingAddressesSection.tsx");
        renderer = readFileSync(consumer, "utf8");
      }
      if (renderedIn.startsWith("app/agent/clients/") && !renderer.includes("<" + entry.exportName)) {
        const workspace = renderedIn.includes("[agencyId]") ? "FutureAgency" : "FutureClients";
        expect(renderer).toContain("<" + workspace);
        renderer = readFileSync("components/progression/" + workspace + ".tsx", "utf8");
        const nested: Record<string,string> = {
          SalesStatus: "ExchangeInstrument", ExchangePerformance: "ExchangeInstrument",
          BringInSaleDrawer: "BusinessSalesActions", AddCardGateModal: "BusinessSalesActions",
        };
        const parent = nested[entry.exportName];
        if (parent) {
          expect(renderer).toContain("<" + parent);
          renderer = readFileSync("components/progression/" + parent + ".tsx", "utf8");
        }
      }
      if (id === "mcp-connection-review") {
        // The consent screen is HTML from a route handler. Check the exported
        // renderer is actually called and its output is served as HTML.
        expect(renderedIn).toBe("app/api/mcp/oauth/authorize/route.ts");
        expect(renderer).toContain("const html = " + entry.exportName + "(");
        expect(renderer).toContain("return new NextResponse(html,");
        expect(renderer).toContain('"Content-Type": "text/html');
      } else {
        expect(renderer).toContain("<" + entry.exportName);
      }
      expect(hasExport(fixture.source, fixture.exportName)).toBe(true);
      const fixtureRenderer = entry.exportName === "AgencyRoster" ? "FutureAgency"
        : entry.exportName === "RemovedClientsTrigger" ? "RemovedClients" : entry.exportName;
      let fixtureCode = readFileSync(fixture.source, 'utf8');
      if (fixture.exportName === 'ClientCardSpecimen' && !fixtureCode.includes(fixtureRenderer)) {
        expect(fixtureCode).toContain('<ClientTeamSpecimen');
        fixtureCode = readFileSync('app/dev/canonical/ClientTeamSpecimen.tsx', 'utf8');
      }
      expect(fixtureCode).toContain(fixtureRenderer);
      if (fixtureRenderer !== entry.exportName) expect(renderer).toContain("function " + fixtureRenderer + "(");
    }
  }
  for (const check of CANONICAL_AUTOMATED_CHECKS) {
    expect(existsSync(check.runner)).toBe(true);
    for (const requirement of check.requirements) expect(REQUIREMENTS.some(({ id }) => id === requirement)).toBe(true);
  }
  for (const [key, review] of [...Object.entries(PAGE_REVIEWS), ...Object.entries(SPECIMEN_REVIEWS)]) {
    expect(reviewErrors(review, key)).toEqual([]);
  }
});

const decision = { revision: "test-revision", evidence: "test artifact" };
const requirements: Evidence[] = REQUIREMENTS.map(({ id }) => ({
  revision: decision.revision, requirement: id, component: "hub", variant: "diary",
  theme: "both", viewport: { width: 800, height: 800 }, accountRole: "director",
  state: "verified", evidence: ["browser"], artifacts: ["test artifact"], note: "fixture evidence",
}));

test("an exception, failure or missing result never inflates verification to 100%", () => {
  const review: Review = { revision: decision.revision, requirements };
  expect(pageCompletion(review, "hub").percent).toBe(100);
  for (const state of ["accepted_exception", "failed", "not_verified"] as const) {
    const changed: Review = { ...review, requirements: [{ ...requirements[0], state, exceptionApproval: "approved" }, ...requirements.slice(1)] };
    const result = pageCompletion(changed, "hub");
    expect(result.percent).toBeLessThan(100);
    expect(result[state === "accepted_exception" ? "exceptions" : state === "failed" ? "failed" : "outstanding"]).toBe(1);
  }
});

test("release requires a current acceptance decision and no open blockers", () => {
  const review: Review = { revision: decision.revision, requirements,
    visualApproval: decision, finalAcceptance: decision, releaseDecision: decision };
  expect(pageCompletion(review, "hub").releaseReady).toBe(true);
  expect(pageCompletion({ ...review, blockers: [{ description: "Missing manual check", artifact: "audit", resolved: false }] }, "hub").releaseReady).toBe(false);
  expect(pageCompletion({ ...review, releaseDecision: { ...decision, revision: "older" } }, "hub").releaseReady).toBe(false);
  expect(pageCompletion({ ...review, requirements: requirements.slice(1) }, "hub").releaseReady).toBe(false);
});
