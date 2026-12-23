// Foundations — the shared design tokens every canonical component inherits.
// Rendered from the REAL token sources: colour + type from the agreed manifests
// (app/dev/components/align/*), spacing/radius/shadow/motion from design/tokens.ts.
// Colour swatches and type use the LIVE CSS vars, so they reflect the current
// theme + the page accent override. This is a read-only reference, not an editor —
// the editable, approvable token workspaces live under /dev/components/align/*.
import type { CSSProperties, ReactNode } from "react";
import {
  Handshake, CalendarCheck, CirclesFour, Layout, ListChecks, Chats, CheckSquare,
  Bell, EnvelopeSimple, Folder, LinkSimple, MagnifyingGlass, Gear, Plus, Check,
  X, CaretRight, DotsThree, ArrowClockwise, Warning,
} from "@phosphor-icons/react/dist/ssr";
import { COLOUR_TOKENS } from "@/app/dev/components/align/colour/manifest";
import { TYPO_TOKENS, SPACING_STEPS } from "@/app/dev/components/align/standards";
import { radius, shadow, glass, motion } from "@/design/tokens";

function Section({ id, title, intro, children }: { id: string; title: string; intro: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="space-y-3">
      <div className="space-y-0.5">
        <h2 id={id} className="text-base font-semibold text-[var(--agent-text-primary)]">{title}</h2>
        <p className="text-[13px] text-[var(--agent-text-secondary)]">{intro}</p>
      </div>
      {children}
    </section>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-2xl border p-4" style={{ borderColor: "var(--fgsh-border)", background: "var(--fgsh-solid)" }}>
      {children}
    </div>
  );
}

export function FoundationsView() {
  // Colour tokens grouped by their manifest group (Brand, Neutral · text, …).
  const colourGroups = COLOUR_TOKENS.reduce<Record<string, typeof COLOUR_TOKENS>>((acc, t) => {
    (acc[t.group] ??= [] as unknown as typeof COLOUR_TOKENS).push(t);
    return acc;
  }, {});
  const typeSizes = TYPO_TOKENS.filter((t) => t.kind === "size");
  const typeOther = TYPO_TOKENS.filter((t) => t.kind !== "size");
  const radii = Object.entries(radius);
  const shadows: { name: string; value: string }[] = [
    { name: "glass.shadowSm", value: glass.shadowSm },
    { name: "glass.shadowMd", value: glass.shadowMd },
    { name: "glass.shadowLg", value: glass.shadowLg },
    { name: "shadow.glass", value: shadow.glass },
    { name: "shadow.glassLifted", value: shadow.glassLifted },
  ];
  const durations: { name: string; ms: number; use: string }[] = [
    { name: "dropdownIn", ms: motion.dropdownIn, use: "Dropdowns / small reveals" },
    { name: "revealIn", ms: motion.revealIn, use: "Row reveal / exit" },
    { name: "backdropIn", ms: motion.backdropIn, use: "Overlay backdrop" },
    { name: "modalIn", ms: motion.modalIn, use: "Modal / drawer entry (spring)" },
    { name: "bloomIn", ms: motion.bloomIn, use: "Page content bloom-in" },
    { name: "speedFast", ms: motion.speedFast, use: "Frequent interactions" },
    { name: "speedBase", ms: motion.speedBase, use: "Occasional interactions" },
    { name: "speedDeliberate", ms: motion.speedDeliberate, use: "Rare / significant" },
  ];
  const easings: { name: string; value: string }[] = [
    { name: "springOvershoot", value: motion.springOvershoot },
    { name: "bloomEase", value: motion.bloomEase },
    { name: "ease", value: motion.ease },
  ];
  const icons: { Icon: typeof CirclesFour; name: string }[] = [
    { Icon: CirclesFour, name: "CirclesFour" }, { Icon: Layout, name: "Layout" },
    { Icon: ListChecks, name: "ListChecks" }, { Icon: Chats, name: "Chats" },
    { Icon: CalendarCheck, name: "CalendarCheck" }, { Icon: Handshake, name: "Handshake" },
    { Icon: CheckSquare, name: "CheckSquare" }, { Icon: Bell, name: "Bell" },
    { Icon: EnvelopeSimple, name: "EnvelopeSimple" }, { Icon: Folder, name: "Folder" },
    { Icon: LinkSimple, name: "LinkSimple" }, { Icon: MagnifyingGlass, name: "MagnifyingGlass" },
    { Icon: Gear, name: "Gear" }, { Icon: Plus, name: "Plus" }, { Icon: Check, name: "Check" },
    { Icon: X, name: "X" }, { Icon: CaretRight, name: "CaretRight" }, { Icon: DotsThree, name: "DotsThree" },
    { Icon: ArrowClockwise, name: "ArrowClockwise" }, { Icon: Warning, name: "Warning" },
  ];

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-xl font-semibold text-[var(--agent-text-primary)]">Foundations</h1>
        <p className="text-sm text-[var(--agent-text-secondary)]">
          The shared tokens every component inherits. Swatches and type render through the live CSS variables,
          so they track the theme and accent you set in the controls. To change a token, edit its source — the
          whole library moves with it.
        </p>
      </header>

      <Section id="fnd-colour" title="Colour" intro="Brand, neutrals and the coordinated semantic set, grouped as the manifest defines them.">
        <div className="space-y-4">
          {Object.entries(colourGroups).map(([group, tokens]) => (
            <Panel key={group}>
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--agent-text-muted)]">{group}</p>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
                {tokens.map((t) => (
                  <div key={t.var} className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden
                      className="h-9 w-9 shrink-0 rounded-lg border"
                      style={{ background: `var(${t.var})`, borderColor: "var(--fgsh-border)" }}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-[var(--agent-text-primary)]">{t.label}</span>
                      <span className="block truncate font-mono text-[10px] text-[var(--agent-text-muted)]">{t.var}</span>
                    </span>
                  </div>
                ))}
              </div>
            </Panel>
          ))}
        </div>
      </Section>

      <Section id="fnd-type" title="Type" intro="The scale shipping today. Each line renders at its token so the hierarchy reads at real size.">
        <Panel>
          <div className="space-y-3">
            {typeSizes.map((t) => (
              <div key={t.var} className="flex items-baseline justify-between gap-4 border-b pb-3 last:border-0 last:pb-0" style={{ borderColor: "var(--fgsh-border)" }}>
                <span className="min-w-0 truncate text-[var(--agent-text-primary)]" style={{ fontSize: `var(${t.var})`, lineHeight: 1.15 }}>
                  {t.label}
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-mono text-[11px] text-[var(--agent-text-secondary)]">{t.proposed}</span>
                  <span className="block font-mono text-[10px] text-[var(--agent-text-muted)]">{t.var}</span>
                </span>
              </div>
            ))}
          </div>
          {typeOther.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t pt-4" style={{ borderColor: "var(--fgsh-border)" }}>
              {typeOther.map((t) => (
                <span key={t.var} className="rounded-md border px-2 py-1 font-mono text-[10px] text-[var(--agent-text-secondary)]" style={{ borderColor: "var(--fgsh-border)" }}>
                  {t.label}: {t.proposed}
                </span>
              ))}
            </div>
          )}
        </Panel>
      </Section>

      <Section id="fnd-spacing" title="Spacing" intro="The rhythm steps — each bar is drawn at its true pixel width.">
        <Panel>
          <div className="space-y-2.5">
            {SPACING_STEPS.map((s) => (
              <div key={s.name} className="flex items-center gap-3">
                <span className="w-16 shrink-0 text-[13px] font-medium text-[var(--agent-text-primary)]">{s.name}</span>
                <span className="h-3 shrink-0 rounded" style={{ width: `${s.px}px`, background: "var(--agent-coral-deep)" }} />
                <span className="shrink-0 font-mono text-[11px] text-[var(--agent-text-muted)]">{s.px}px</span>
                <span className="min-w-0 truncate text-[12px] text-[var(--agent-text-secondary)]">{s.use}</span>
              </div>
            ))}
          </div>
        </Panel>
      </Section>

      <Section id="fnd-radius" title="Radius" intro="Corner radii — agent-system and the slightly larger glass set.">
        <Panel>
          <div className="flex flex-wrap gap-4">
            {radii.map(([name, px]) => (
              <div key={name} className="flex flex-col items-center gap-1.5">
                <span className="h-14 w-14 border" style={{ borderRadius: `${px}px`, background: "var(--agent-surface-elevated)", borderColor: "var(--fgsh-border)" }} />
                <span className="text-[11px] font-medium text-[var(--agent-text-primary)]">{name}</span>
                <span className="font-mono text-[10px] text-[var(--agent-text-muted)]">{px === 999 ? "pill" : `${px}px`}</span>
              </div>
            ))}
          </div>
        </Panel>
      </Section>

      <Section id="fnd-shadow" title="Shadow" intro="Elevation — the glass shadow stack.">
        <Panel>
          <div className="flex flex-wrap gap-5">
            {shadows.map((s) => (
              <div key={s.name} className="flex flex-col items-center gap-2">
                <span className="h-16 w-24 rounded-xl" style={{ background: "var(--fgsh-solid)", boxShadow: s.value as string }} />
                <span className="font-mono text-[10px] text-[var(--agent-text-muted)]">{s.name}</span>
              </div>
            ))}
          </div>
        </Panel>
      </Section>

      <Section id="fnd-motion" title="Motion" intro="The canonical durations and easings. Rule of thumb: the more frequent the action, the less it animates.">
        <div className="grid gap-4 md:grid-cols-2">
          <Panel>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--agent-text-muted)]">Durations</p>
            <div className="space-y-2">
              {durations.map((d) => (
                <div key={d.name} className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[12px] text-[var(--agent-text-primary)]">{d.name}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-[12px] text-[var(--agent-text-secondary)]">{d.use}</span>
                  <span className="shrink-0 font-mono text-[11px] text-[var(--agent-text-muted)]">{d.ms}ms</span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--agent-text-muted)]">Easings</p>
            <div className="space-y-2">
              {easings.map((e) => (
                <div key={e.name} className="space-y-0.5">
                  <span className="block font-mono text-[12px] text-[var(--agent-text-primary)]">{e.name}</span>
                  <span className="block font-mono text-[10px] text-[var(--agent-text-muted)]">{e.value}</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </Section>

      <Section id="fnd-icons" title="Icons" intro="Phosphor is the canonical icon set across the agent app. A sample of the common glyphs.">
        <Panel>
          <div className="grid grid-cols-3 gap-y-4 sm:grid-cols-5 lg:grid-cols-7">
            {icons.map(({ Icon, name }) => (
              <div key={name} className="flex flex-col items-center gap-1.5">
                <Icon size={22} weight="regular" style={{ color: "var(--agent-text-primary)" } as CSSProperties} />
                <span className="font-mono text-[9px] text-[var(--agent-text-muted)]">{name}</span>
              </div>
            ))}
          </div>
        </Panel>
      </Section>
    </div>
  );
}
