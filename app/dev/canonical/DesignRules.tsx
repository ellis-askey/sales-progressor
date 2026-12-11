import Link from "next/link";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CANONICAL_RULES, CLAUSE_CLARIFICATIONS } from "./rules";
import { DISCIPLINES } from "@/app/dev/components/align/standards";
import { RuleSpecimen } from "./RuleSpecimen";
import "@/app/dev/components/align/align.css";
import "@/app/dev/components/align/colour/colour.css";
import "@/app/dev/futureglass/colour/colour.css";
import "@/app/dev/components/align/surfaces/surfaces.css";
import "@/app/dev/components/align/iconography/iconography.css";

const sources = [
  { id: "authority", title: "Design-system authority and workflow", path: "docs/design-system/INDEX.md", read: () => readFile(join(process.cwd(), "docs/design-system/INDEX.md"), "utf8"), groups: [] },
  { id: "workflow", title: "Development laws and UI governance", path: "CLAUDE.md", read: () => readFile(join(process.cwd(), "CLAUDE.md"), "utf8"), groups: ["content", "components", "navigation", "interaction"] },
  { id: "voice", title: "Product voice", path: "docs/reference/VOICE.md", read: () => readFile(join(process.cwd(), "docs/reference/VOICE.md"), "utf8"), groups: ["content"] },
  { id: "motion", title: "Animation standards and amendments", path: "docs/polish-pass/ANIMATION_STANDARDS.md", read: () => readFile(join(process.cwd(), "docs/polish-pass/ANIMATION_STANDARDS.md"), "utf8"), groups: ["motion", "interaction"] },
  { id: "future-glass", title: "Historical Liquid Glass reference", path: "docs/reference/design-system/README.md", read: () => readFile(join(process.cwd(), "docs/reference/design-system/README.md"), "utf8"), groups: ["components", "surfaces", "navigation"] },
  { id: "decisions", title: "Design-system decision history", path: "docs/design-system/DECISIONS.md", read: () => readFile(join(process.cwd(), "docs/design-system/DECISIONS.md"), "utf8"), groups: [] },
  { id: "exceptions", title: "Design-system exceptions", path: "docs/design-system/EXCEPTIONS.md", read: () => readFile(join(process.cwd(), "docs/design-system/EXCEPTIONS.md"), "utf8"), groups: [] },
  { id: "inventory", title: "Historical inventory and migration evidence", path: "docs/design-system/ALIGN_LIBRARY_AUDIT.md", read: () => readFile(join(process.cwd(), "docs/design-system/ALIGN_LIBRARY_AUDIT.md"), "utf8"), groups: [] },
];

const ruleUrl = (discipline?: string, source?: string) => {
  const query = new URLSearchParams({ view: "design-rules" });
  if (discipline) query.set("discipline", discipline);
  if (source) query.set("source", source);
  return "/dev/canonical?" + query;
};

export async function DesignRules({ discipline, source, decisions }: {
  discipline?: string;
  source?: string;
  decisions: Record<string, unknown>;
}) {
  const active = DISCIPLINES.find(({ id }) => id === discipline);
  const document = sources.find(({ id }) => source === id);
  const markdown = document ? await document.read().catch(() => null) : null;
  const decision = decisions.iconography;
  const iconographyDecision = decision && typeof decision === "object" && "status" in decision && typeof decision.status === "string"
    ? { status: decision.status, note: "note" in decision && typeof decision.note === "string" ? decision.note : undefined }
    : undefined;

  return <div className="space-y-4">
    <h1 className="text-xl font-semibold">Design rules</h1>
    <nav aria-label="Design disciplines" className="grid gap-2 md:grid-cols-2">
      {DISCIPLINES.map((entry) => <Link key={entry.id} href={ruleUrl(entry.id)} aria-current={active?.id === entry.id ? "page" : undefined}
        className="fg-surface rounded-xl p-3 text-sm aria-[current=page]:ring-1 aria-[current=page]:ring-[var(--agent-border-focus)]">
        <span className="block font-semibold">{entry.name}</span>
        <span className="text-xs text-[var(--agent-text-secondary)]">{entry.desc}</span>
      </Link>)}
    </nav>
    {active && <section className="space-y-3" aria-label={active.name}>
      <div className="fg-surface rounded-xl p-4">
        <h2 className="font-semibold">{active.name}</h2>
        <p className="text-sm">{active.state === "agreed" ? "Agreed foundational discipline" : "Reconciliation discipline. Individual agreed requirements apply while the discipline remains open."}</p>
        <ul className="mt-3 space-y-2 text-sm">
          {CANONICAL_RULES.filter((rule) => rule.discipline === active.id).map((rule) => <li key={rule.id} id={rule.id}><b>{rule.title}</b> · {rule.text} <small>({rule.status} · {rule.scope})</small>{CLAUSE_CLARIFICATIONS[rule.id]?.map((id) => <div key={id}>Clarifies <code>{id}</code></div>)}{rule.supersedes.map((id) => <div key={id}>Supersedes <code>{id}</code></div>)}</li>)}

        </ul>

      </div>
      {!document && <RuleSpecimen discipline={active.id} iconographyDecision={iconographyDecision} />}
    </section>}
    <section className="fg-surface space-y-2 rounded-xl p-4">
      <h2 className="font-semibold">Reference and decisions</h2>
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {sources.filter((entry) => !active || !entry.groups.length || entry.groups.includes(active.id)).map((entry) =>
          <li key={entry.id}><Link className="underline" href={ruleUrl(active?.id, entry.id)}>{entry.title}</Link></li>)}
      </ul>
      {active?.href && <Link className="block text-sm underline" href={active.href}>Original Align specification</Link>}
      <details className="text-sm">
        <summary className="cursor-pointer">Recorded Align decisions</summary>
        {Object.entries(decisions).filter(([key]) => key !== "coverage").map(([key, record]) => (
          <details key={key} className="ml-4 mt-2"><summary className="cursor-pointer">{key}</summary>
            <pre className="overflow-x-auto whitespace-pre-wrap text-xs">{JSON.stringify(record, null, 2)}</pre>
          </details>
        ))}
      </details>
    </section>
    {document && <article className="canonical-source fg-surface rounded-xl p-4 text-sm">
      <h2>{document.title}</h2>
      <code>{document.path}</code>
      {markdown ? <Markdown remarkPlugins={[remarkGfm]} components={{ a: ({ href, children }) =>
        href?.startsWith("/") || href?.startsWith("https://") || href?.startsWith("#")
          ? <a href={href}>{children}</a> : <span>{children}</span>
      }}>{markdown}</Markdown> : <p>The source is unavailable in this checkout.</p>}
    </article>}
  </div>;
}
