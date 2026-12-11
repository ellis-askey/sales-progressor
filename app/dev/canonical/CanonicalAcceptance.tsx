import Link from "next/link";
import type { ReactNode } from "react";
import {
  ACCEPTANCE_CHECKLIST, ACCEPTANCE_VERSION, FINAL_PAGE_CHECKLIST, GROUPS, GROUP_LABEL, LIFECYCLE,
  EVIDENCE_LABEL, RESULT_LABEL, lifecycleLabel, type Requirement,
} from "@/app/dev/components/align/acceptance";
import { COMPONENT_REGISTRY, groupResult, type ComponentRecord } from "@/app/dev/components/align/acceptance-registry";
import { PAGES, SHARED_ELEMENTS, DONE_STATUSES, type EntryStatus } from "@/app/dev/components/align/coverage/coverage-data";
import { DISCIPLINES, ENFORCED_RULES, MANUAL_RULES } from "@/app/dev/components/align/standards";
import { CanonicalCompliance } from "./CanonicalCompliance";
import { CANONICAL_INDEX } from "./discovery";
import { CANONICAL_AUTOMATED_CHECKS } from "./automated-checks";
import { PAGE_REVIEWS, SPECIMEN_REVIEWS, pageCompletion } from "./acceptance-ledger";
import { HubAcceptancePilot } from "./HubAcceptancePilot";

type SavedCoverage = Partial<Record<string, Record<string, { status: EntryStatus; note?: string }>>>;
type Approval = { status: string; version: string; at: string; note?: string };
export type CanonicalRegistration = { id: string; title: string; kind: "Component" | "Complete card"; example: ReactNode };

const PAGE_HISTORY: Record<string, readonly string[]> = {
  hub: ["operational-workspace", "combined-attention-card", "todays-diary-card", "lw-"],
  reminders: ["fg-reminders", "reminder-"],
  enquiries: ["fg-enquiries", "enquiries-"],
  completions: ["fg-completions", "completions-"],
  todo: ["fg-todo", "todo-"],
  updates: ["fg-updates", "updates-"],
  "auto-emails": ["auto-email-"],
  "my-files": ["files-"],
  chains: ["chains-"],
};

const coverageLabels: Record<EntryStatus, string> = {
  not_reviewed: "Not reviewed", refine: "Refinement requested", approved: "Approved", reuse: "Uses approved", excepted: "Excepted",
};
const reportLinks: Record<string, string> = {
  hub: "/dev/canonical?view=acceptance&report=hub",
  chains: "/dev/canonical?view=acceptance&report=chains",
  todo: "/dev/canonical?view=acceptance&report=todo",
  "auto-emails": "/dev/canonical?view=acceptance&report=automated-emails",
};

function RuleReferences({ refs }: { refs: string[] }) {
  return <ul className="text-xs text-[var(--agent-text-secondary)]">
    {refs.map((ref) => {
      const discipline = DISCIPLINES.find(({ id }) => ref === `discipline:${id}`);
      const automatic = ENFORCED_RULES.find(({ id }) => ref === `rule:${id}`);
      return <li key={ref}>{discipline ? <Link className="underline" href={`/dev/canonical?view=design-rules&discipline=${discipline.id}`}>{discipline.name}</Link>
        : automatic?.label ?? ref.replace(/^(manual|rule):/, "")}</li>;
    })}
  </ul>;
}

function Requirements({ items }: { items: Requirement[] }) {
  return <ul className="divide-y divide-[var(--agent-border-subtle)]">
    {items.map((item) => <li key={item.id} className="py-2 text-sm">
      <strong>{item.title}</strong> <small>· Enforcement potential: {item.enforcement}</small>
      <RuleReferences refs={item.refs} />
    </li>)}
  </ul>;
}

function HistoricalRecord({ record }: { record: ComponentRecord }) {
  return <details className="border-t border-[var(--agent-border-subtle)] py-2 text-sm">
    <summary className="cursor-pointer">{record.name} · {lifecycleLabel(record.lifecycle)}</summary>
    <div className="mt-2 space-y-2">
      <code className="break-all text-xs">{record.canonicalPath}</code>
      <p>{record.registered ? "Registered in Align" : "No standalone Align registration"} · {record.kind}</p>
      {record.note && <p>{record.note}</p>}
      <ul className="space-y-1">
        {GROUPS.map((group) => {
          const result = groupResult(record, group);
          return <li key={group}><b>{GROUP_LABEL[group]}</b> · {RESULT_LABEL[result.state]}
            {result.evidence.length > 0 && <> · {result.evidence.map((kind) => EVIDENCE_LABEL[kind]).join(", ")}</>}
            {result.note && <p className="text-[var(--agent-text-secondary)]">{result.note}</p>}
          </li>;
        })}
      </ul>
      {record.deps.length > 0 && <p>Dependencies: {record.deps.join(", ")}</p>}
      {record.exceptions?.map((exception, index) => <p key={index}><b>Recorded Align exception</b> · {exception.scope}: {exception.reason}</p>)}
    </div>
  </details>;
}

export function CanonicalAcceptance({ registrations, inspect, coverage, approvals, report }: {
  registrations: CanonicalRegistration[];
  inspect?: string;
  coverage: SavedCoverage;
  approvals: Record<string, Approval>;
  report?: { title: string; content: ReactNode };
}) {
  const inspected = registrations.find(({ id }) => id === inspect);
  return <div className="space-y-4">
    <h1 className="text-xl font-semibold">Acceptance</h1>
    <p className="text-sm">Canonical registration, visual approval, functional acceptance and release readiness are recorded separately. Historical Align evidence stays visible and does not confer Canonical sign-off.</p>

    <section className="fg-surface space-y-2 rounded-xl p-4">
      <h2 className="font-semibold">Application coverage and page acceptance</h2>
      <p className="text-xs">Verification percentage uses verified checks only. Accepted exceptions are reported separately. Founder decisions are outside the verification denominator.</p>
      {PAGES.map((page) => {
        const saved = coverage[page.id] ?? {};
        const library = registrations.filter(({ id }) => CANONICAL_INDEX[id]?.composition?.page === page.id);
        const review = PAGE_REVIEWS[page.id];
        const stats = pageCompletion(review, page.id);
        const prefixes = PAGE_HISTORY[page.id] ?? [];
        const historical = COMPONENT_REGISTRY.filter(({ id }) => prefixes.some((prefix) => prefix.endsWith("-") ? id.startsWith(prefix) : id === prefix));
        const triaged = page.register.filter((entry) => DONE_STATUSES.includes(saved[entry.id]?.status)).length;
        const audited = historical.length > 0 || Object.keys(saved).length > 0;
        return <details key={page.id} className="border-t border-[var(--agent-border-subtle)] py-2 text-sm">
          <summary className="cursor-pointer"><b>{page.name}</b> · {audited ? "Align evidence recorded" : "No review evidence recorded"} · {page.id === "hub" ? "Scoped evidence pilot" : `${stats.percent ?? "—"}${stats.percent == null ? "" : "%"} Canonical`} · {library.length} specimens</summary>
          <div className="mt-3 space-y-3">
            {page.id === "hub" && <HubAcceptancePilot visuallyApproved={stats.visuallyApproved} />}
            <p><code>{page.route}</code> · Align inventory {triaged}/{page.register.length} triaged. Canonical {stats.verified} verified, {stats.exceptions} accepted exceptions, {stats.failed} failed, {stats.outstanding} outstanding, {stats.notApplicable} not applicable.</p>
            <ul className="space-y-1">
              <li>Canonical visual approval · {stats.visuallyApproved ? review?.visualApproval?.evidence : "Not recorded"}</li>
              <li>Canonical functional acceptance · {stats.rows.filter(({ requirement, result }) => requirement.group === "functional" && result?.state === "verified").length} verified requirements</li>
              <li>Final acceptance · {stats.finallyAccepted ? review?.finalAcceptance?.evidence : "Outstanding"}</li>
              <li>Release readiness · {stats.releaseReady ? review?.releaseDecision?.evidence : "Not release ready"}</li>
            </ul>
            {stats.blockers.map((blocker) => <p key={blocker.artifact}>Release blocker · {blocker.description} · {blocker.artifact}</p>)}
            {reportLinks[page.id] && <Link className="underline" href={reportLinks[page.id]}>Read the page’s acceptance report</Link>}
            {library.length > 0 && <ul className="grid gap-1 md:grid-cols-2">
              {library.map(({ id, title, kind }) => <li key={id}><Link className="underline" href={`/dev/canonical#${id}`}>{title}</Link> · {kind}</li>)}
            </ul>}
            <details><summary className="cursor-pointer">Canonical requirement results</summary>
              <ul className="mt-2 space-y-1">{stats.rows.map(({ requirement, result }) => <li key={requirement.id}>
                {requirement.title} · <b>{RESULT_LABEL[result?.state ?? "not_verified"]}</b>
                {result && <span> · {result.evidence.map((kind) => EVIDENCE_LABEL[kind]).join(", ")} · {result.note} · {result.revision} · {result.variant} · {result.theme} · {typeof result.viewport === "string" ? result.viewport : `${result.viewport.width}×${result.viewport.height}`} · {result.accountRole} · {result.artifacts.join(", ")}</span>}
              </li>)}</ul>
            </details>
            <details><summary className="cursor-pointer">Historical Align inventory and verification</summary>
              <ul className="mt-2">{page.register.map((entry) => <li key={entry.id}>{entry.label} · {coverageLabels[saved[entry.id]?.status ?? "not_reviewed"]}{saved[entry.id]?.note ? ` · ${saved[entry.id].note}` : ""}</li>)}</ul>
              {historical.map((record) => <HistoricalRecord key={record.id} record={record} />)}
            </details>
          </div>
        </details>;
      })}
      <details className="text-sm"><summary className="cursor-pointer">Shared application inventory</summary>
        <ul className="mt-2">{SHARED_ELEMENTS.map((item) => <li key={item.id}>{item.label}</li>)}</ul>
      </details>
    </section>

    {report && <section className="canonical-source fg-surface rounded-xl p-4 text-sm"><h2>{report.title}</h2>{report.content}</section>}

    <section className="fg-surface space-y-3 rounded-xl p-4">
      <h2 className="font-semibold">Component Acceptance Standard · {ACCEPTANCE_VERSION}</h2>
      <p className="text-sm">Runnable checks cover parts of {new Set(CANONICAL_AUTOMATED_CHECKS.flatMap((check) => check.requirements)).size} requirements. This list records coverage, separate from run results and sign-off.</p>
      <ul className="text-sm">{CANONICAL_AUTOMATED_CHECKS.map((check) => <li key={check.id}>{check.target} · <code>{check.runner}</code></li>)}</ul>
      <details><summary className="cursor-pointer">Approval lifecycle and result definitions</summary>
        <ul className="mt-2 space-y-1 text-sm">{LIFECYCLE.map((stage) => <li key={stage.id}><b>{stage.label}</b> · {stage.desc}</li>)}</ul>
        <p className="mt-2 text-sm">{Object.values(RESULT_LABEL).join(" · ")}</p>
      </details>
      {GROUPS.map((group) => <details key={group}><summary className="cursor-pointer">{GROUP_LABEL[group]}</summary>
        <Requirements items={ACCEPTANCE_CHECKLIST.filter((requirement) => requirement.group === group)} />
      </details>)}
      <details><summary className="cursor-pointer font-semibold">Final page acceptance checklist</summary><Requirements items={FINAL_PAGE_CHECKLIST} /></details>
    </section>

    <section id="canonical-checks" className="fg-surface space-y-3 rounded-xl p-4">
      <h2 className="font-semibold">Canonical registrations and compliance</h2>
      <p className="text-sm">Open a registered specimen to run the shared automated checks against its rendered preview. Findings do not change approval or verification records.</p>
      {inspected && <CanonicalCompliance key={inspected.id}>{inspected.example}</CanonicalCompliance>}
      <ul className="grid gap-2 text-sm md:grid-cols-2">
        {registrations.map(({ id, title, kind }) => <li key={id}>
          <Link className="underline" href={`/dev/canonical?view=acceptance&inspect=${id}#canonical-checks`}>{title}</Link>
          <span> · {kind} · {pageCompletion(SPECIMEN_REVIEWS[id], id).visuallyApproved ? "Visual approval recorded" : "Canonical approval not recorded"}</span>
          <code className="block break-all text-xs">{CANONICAL_INDEX[id]?.source} · {CANONICAL_INDEX[id]?.exportName}</code>
          <details className="text-xs"><summary>Discovery and evidence</summary>
            <p>Applicability · {CANONICAL_INDEX[id]?.applicability}</p>
            <p>Variants · {CANONICAL_INDEX[id]?.variants.join(", ")}</p>
            <p>States · {CANONICAL_INDEX[id]?.states.join(", ")}</p>
            <p>Rules · {CANONICAL_INDEX[id]?.ruleIds.join(", ")}</p>
            <p>Dependencies · {CANONICAL_INDEX[id]?.dependencies.join(", ") || "None indexed"}</p>
            <p>{CANONICAL_INDEX[id]?.replacementGuidance}</p>
            {SPECIMEN_REVIEWS[id]?.requirements.map((result) => <p key={result.requirement}>{result.requirement} · {RESULT_LABEL[result.state]} · {result.variant} · {result.artifacts.join(", ")}</p>)}
          </details>
        </li>)}
      </ul>
      <details><summary className="cursor-pointer">Automated and manual checks</summary>
        <ul className="mt-2 text-sm">{ENFORCED_RULES.map((rule) => <li key={rule.id}>{rule.label} · {rule.expected}</li>)}</ul>
        <p className="mt-2 text-sm">The checker also scans accessible icon names and target sizes.</p>
        <ul className="mt-2 space-y-1 text-sm">{MANUAL_RULES.map((rule) => <li key={`${rule.discipline}-${rule.rule}`}>{rule.rule} · {rule.why}</li>)}</ul>
      </details>
    </section>

    <section className="fg-surface space-y-2 rounded-xl p-4">
      <h2 className="font-semibold">Historical approvals, findings and exceptions</h2>
      <details><summary className="cursor-pointer">Stored Future Glass approval evidence</summary>
        <ul className="mt-2 space-y-1 text-sm">{Object.entries(approvals).map(([id, record]) =>
          <li key={id}><b>{id}</b> · {record.status} · {record.version} · {record.at}{record.note ? ` · ${record.note}` : ""}</li>
        )}</ul>
        {Object.keys(approvals).length === 0 && <p className="text-sm">No stored approval records were available for this account.</p>}
      </details>
      <details><summary className="cursor-pointer">Align component and complete composition records ({COMPONENT_REGISTRY.length})</summary>
        {COMPONENT_REGISTRY.map((record) => <HistoricalRecord key={record.id} record={record} />)}
      </details>
      <Link href="/dev/components/align/acceptance" className="block text-sm underline">Original Align acceptance record</Link>
    </section>
  </div>;
}
