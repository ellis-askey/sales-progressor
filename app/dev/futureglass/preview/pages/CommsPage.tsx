"use client";

// Updates (Comms) — the agency-wide activity feed. Faithful to the real
// /agent/comms: every confirmed step, update, note and reply across the whole
// pipeline, bucketed by day, with a compose-an-update affordance at the top.
// Each row carries its file so the feed reads across files, and opens that file
// on click. Everything is live against the preview store (sending an update
// lands it in Today) and nothing leaves memory — no email is ever sent.

import { useMemo, useState } from "react";
import { PaperPlaneTilt, MagnifyingGlass, ChatCircleDots } from "@phosphor-icons/react";
import { usePreview } from "../state/preview-context";
import { displayAddress, TODAY, type ActivityItem, type ActivityKind, type Side } from "../data/fixtures";
import { SxButton, SxMenu, SxFloatField, SxSegmented, SxChip, SxInput } from "../../studio/primitives";
import { PkPageHead, PkSection, PkCard, PkPill, PkEmpty, PxBtn, fmtRelative } from "../kit/PageKit";

type TypeF = "all" | "milestone" | "update" | "note" | "reply" | "audit";
type WhoF = "all" | ActivityItem["who"];
type SideF = "all" | Side;

const TYPE_OPTS: { value: TypeF; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "milestone", label: "Milestones" },
  { value: "update", label: "Updates" },
  { value: "note", label: "Notes" },
  { value: "reply", label: "Replies" },
  { value: "audit", label: "Changes" },
];
const WHO_OPTS: { value: WhoF; label: string }[] = [
  { value: "all", label: "Anyone" },
  { value: "agent", label: "Team" },
  { value: "client", label: "Client" },
  { value: "solicitor", label: "Solicitor" },
  { value: "system", label: "Automated" },
];
const SIDE_OPTS: { value: SideF; label: string }[] = [
  { value: "all", label: "Both sides" },
  { value: "vendor", label: "Seller" },
  { value: "purchaser", label: "Buyer" },
];

function kindColour(k: ActivityKind): string {
  return k === "reply" ? "var(--sx-info)"
    : k === "milestone" ? "var(--sx-ok)"
    : k === "note" ? "var(--sx-prog)"
    : k === "audit" ? "var(--sx-text-3)"
    : k === "document" ? "var(--sx-info)"
    : "var(--coral)";
}
const whoLabel = (w: ActivityItem["who"]) =>
  w === "agent" ? "Team" : w === "client" ? "Client" : w === "solicitor" ? "Solicitor" : "Automated";
const sideLabel = (s: Side | null) => (s === "vendor" ? "Seller side" : s === "purchaser" ? "Buyer side" : null);

// Day bucket derived from the ISO `at`, relative to the fixtures' fixed today.
const TODAY_STR = TODAY.slice(0, 10);
const YESTERDAY_STR = new Date(Date.parse(TODAY) - 86400000).toISOString().slice(0, 10);
function bucketOf(iso: string): "Today" | "Yesterday" | "Earlier" {
  const d = iso.slice(0, 10);
  if (d >= TODAY_STR) return "Today";
  if (d === YESTERDAY_STR) return "Yesterday";
  return "Earlier";
}
const BUCKET_ORDER: Array<"Today" | "Yesterday" | "Earlier"> = ["Today", "Yesterday", "Earlier"];

export function CommsPage() {
  const p = usePreview();
  const activeFiles = p.files.filter((f) => f.status === "active");

  const [type, setType] = useState<TypeF>("all");
  const [who, setWho] = useState<WhoF>("all");
  const [side, setSide] = useState<SideF>("all");
  const [q, setQ] = useState("");

  const [composeOpen, setComposeOpen] = useState(false);
  const [composeFileId, setComposeFileId] = useState<string>(activeFiles[0]?.id ?? "");
  const [body, setBody] = useState("");

  const needle = q.trim().toLowerCase();
  const items = useMemo(() => p.activity.filter((a) => {
    if (type !== "all" && a.kind !== type) return false;
    if (who !== "all" && a.who !== who) return false;
    if (side !== "all" && a.side !== side) return false;
    if (needle) {
      const f = p.fileById(a.fileId);
      if (!f || !displayAddress(f).toLowerCase().includes(needle)) return false;
    }
    return true;
  }), [p, type, who, side, needle]);

  const buckets = useMemo(() => {
    const map = new Map<string, ActivityItem[]>();
    for (const a of items) {
      const b = bucketOf(a.at);
      if (!map.has(b)) map.set(b, []);
      map.get(b)!.push(a);
    }
    return BUCKET_ORDER.filter((b) => map.has(b)).map((b) => ({ label: b, items: map.get(b)! }));
  }, [items]);

  // Brand-new agency — nothing has happened yet.
  if (p.files.length === 0) {
    return (
      <div className="px-enter">
        <PkPageHead eyebrow="Across every file" title="Updates" sub="Confirmed steps, updates, shared notes and replies land here as they happen across your pipeline." />
        <PkCard soft>
          <PkEmpty
            icon={<ChatCircleDots size={22} />}
            title="No updates yet"
            desc="When you add a sale and work it, every confirmed step, shared note and reply appears here, newest first."
            action={<PxBtn variant="primary" onClick={() => p.navigate("newsale")}>Add your first sale</PxBtn>}
          />
        </PkCard>
      </div>
    );
  }

  const composeFile = p.fileById(composeFileId) ?? activeFiles[0];

  return (
    <div className="px-enter-stagger">
      <PkPageHead
        eyebrow="Across every file"
        title="Updates"
        sub="Every confirmed step, update, shared note and reply across your pipeline, newest first."
        actions={<PxBtn variant="primary" icon={<PaperPlaneTilt size={15} />} onClick={() => setComposeOpen((o) => !o)}>Compose update</PxBtn>}
      />

      {composeOpen && composeFile && (
        <PkCard pad style={{ marginBottom: "var(--sp-section)" }}>
          <div className="pk-card-title" style={{ marginBottom: 12 }}><PaperPlaneTilt size={17} /> Compose an update</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12, flexWrap: "wrap" }}>
            <span className="pk-stat-label">Sending about</span>
            <SxMenu
              trigger={() => <span className="sx-btn sx-btn-sec" data-size="sm">{composeFile.line1}</span>}
              items={activeFiles.slice(0, 7).map((f) => ({ label: f.line1, onSelect: () => setComposeFileId(f.id) }))}
            />
            <span className="pk-metaline">{composeFile.town} {composeFile.postcode}</span>
          </div>
          <SxFloatField label="Message to the client" value={body} onChange={setBody} multiline rows={3} help="Shared with the buyer and seller on their portal." />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
            <PxBtn variant="tertiary" onClick={() => { setComposeOpen(false); setBody(""); }}>Cancel</PxBtn>
            <SxButton
              icon={<PaperPlaneTilt size={15} />}
              successLabel="Sent"
              onRun={async () => {
                if (!body.trim()) return false;
                const ok = await p.sendUpdate(composeFile.id, body.trim());
                if (ok) setBody("");
                return ok;
              }}
            >Send update</SxButton>
          </div>
        </PkCard>
      )}

      <PkSection>
        <PkCard pad style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
            <div style={{ flex: "1 1 240px", minWidth: 200 }}>
              <SxInput value={q} onChange={setQ} placeholder="Search by file address" leftIcon={<MagnifyingGlass size={15} />} />
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <SxSegmented size="sm" value={who} onChange={(v) => setWho(v)} options={WHO_OPTS} />
              <SxSegmented size="sm" value={side} onChange={(v) => setSide(v)} options={SIDE_OPTS} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 12 }}>
            {TYPE_OPTS.map((t) => (
              <SxChip key={t.value} active={type === t.value} onClick={() => setType(t.value)}>{t.label}</SxChip>
            ))}
          </div>
        </PkCard>

        {buckets.length === 0 ? (
          <PkCard soft>
            <PkEmpty icon={<MagnifyingGlass size={22} />} title="No updates match" desc="Try a different filter, or clear the search." />
          </PkCard>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {buckets.map((b) => (
              <div key={b.label}>
                <div className="pk-section-head">
                  <h2 className="pk-section-title" style={{ fontSize: 15 }}>{b.label}</h2>
                  <span className="pk-section-note">{b.items.length} {b.items.length === 1 ? "update" : "updates"}</span>
                </div>
                <PkCard soft>
                  <div className="pk-rows">
                    {b.items.map((a) => <CommsRow key={a.id} a={a} />)}
                  </div>
                </PkCard>
              </div>
            ))}
          </div>
        )}
      </PkSection>
    </div>
  );
}

function CommsRow({ a }: { a: ActivityItem }) {
  const p = usePreview();
  const f = p.fileById(a.fileId);
  const sl = sideLabel(a.side);
  return (
    <div className="pk-row" data-interactive="true" style={{ alignItems: "flex-start" }} onClick={() => p.navigate("file", a.fileId)}>
      <span className="pk-dot" style={{ marginTop: 7, background: kindColour(a.kind) }} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span className="pk-addr" style={{ fontSize: 13.5 }}>{f ? f.line1 : "—"}</span>
          {a.kind === "note" && <PkPill tone="neutral">Internal</PkPill>}
          {a.visibleToClient && <PkPill tone="info">Shared with client</PkPill>}
          {a.unread && <span className="pk-dot" style={{ background: "var(--coral)" }} aria-label="Unread" />}
        </div>
        <div style={{ fontSize: 13.5, color: "var(--sx-text)", marginTop: 2 }}>{a.title}</div>
        {a.body && <div className="pk-metaline" style={{ marginTop: 2 }}>{a.body}</div>}
        <div className="pk-metaline" style={{ fontSize: 11.5, color: "var(--sx-meta)", marginTop: 3 }}>
          <span>{whoLabel(a.who)}</span>
          {sl && <span>{sl}</span>}
          <span>{fmtRelative(a.at)}</span>
        </div>
      </div>
    </div>
  );
}
