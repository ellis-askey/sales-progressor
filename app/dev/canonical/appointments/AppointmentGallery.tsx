"use client";
import { useEffect, useState } from "react";
import { ArrowSquareOut, CaretLeft, CaretRight, ArrowCounterClockwise } from "@phosphor-icons/react";
import { Checkbox } from "@/components/ui/Checkbox";
import { FutureGlassSelect } from "@/components/ui/Select";
import { StatePicker } from "../HubCardSpecimens";
import { useCanonicalEnv } from "../dock-context";
import { AgentExamples } from "./AgentExamples";
import { SettingsExamples } from "./SettingsExamples";
import { ClientExamples } from "./ClientExamples";
import { sections } from "./examples";
import styles from "./gallery.module.css";
type Group = (typeof sections)[number];
type Card = Group["cards"][number];
// Filter existing examples. Preserve the full gallery's state numbers, review
// ticks and deep links so either view always opens the same fixture.
const phase1States: Record<string, number[]> = {
  "sale-introduction-milestone": [2, 3, 4, 5],
  "sale-video-appointment-drawer": [21, 22, 23, 24, 25, 26],
  "sale-introduction-notes": [5, 6],
  "booking-booking-review": [3, 4],
  "exceptions-invitation-link": [0, 1, 3, 4],
};
const phase3States: Record<string, number[]> = {
  "availability-weekly-hours": [4, 5, 3, 2],
  "availability-booking-rules": [4, 5, 6],
  "availability-time-off": [4, 3, 5, 1],
  "availability-what-clients-see": [4, 5, 6, 7, 8, 9, 10, 11, 1, 2, 3],
  "availability-calendar-video": [0, 1, 2],
  "availability-save-changes": [4, 5, 6, 3, 1, 2],
  "appointments-video-appointments": [3, 4, 5, 0, 1, 2],
  "appointments-invitations": [1, 2, 3, 0],
  "appointments-appointment-defaults": [3, 0, 1, 2],
  "appointments-staff-overrides": [2, 3, 0, 1],
  "appointments-sample-sale": [3, 4, 5, 1, 2],
};
function emptyReason(id: string, option: string) {
  if (
    option === "Not invited" &&
    ["sale-activity-history", "sale-activity-notes", "portal-appointment", "portal-latest-updates"].includes(
      id,
    )
  )
    return "No invitation sent yet.";
  if (id === "portal-appointment" && option === "Completed")
    return "Completed calls appear in Latest updates.";
  return "";
}
type Props = {
  group: Group;
  card: Card;
  index: number;
  select: (index: number) => void;
  jump: (id: string) => void;
  immersive: boolean;
  visibleStates?: number[];
};
function Example({ group, card, index, select, jump, immersive, visibleStates }: Props) {
  const { id, title, options } = card,
    option = options[index];
  const indices = visibleStates ?? options.map((_, i) => i);
  const position = indices.indexOf(index);
  const [revision, refresh] = useState(0),
    [seen, tick] = useState(false);
  const key = "appointment-" + id + "-" + index;
  useEffect(() => {
    try {
      tick(localStorage.getItem(key) === "seen");
    } catch {
      tick(false);
    }
  }, [key]);
  const choose = (i: number) => {
    select(indices[(i + indices.length) % indices.length]);
    refresh((v) => v + 1);
  };
  const reason = immersive && group.page === "sale" ? "" : emptyReason(id, option);
  const Renderer = ["sale", "hub"].includes(group.page)
    ? AgentExamples
    : ["availability", "appointments", "connections"].includes(group.page)
      ? SettingsExamples
      : ClientExamples;
  return (
    <section id={"appointment-" + id} className={styles.card} aria-label={title}>
      {!immersive && (
        <h3 className="text-sm font-semibold">
          <Checkbox
            checked={seen}
            label={
              <>
                {title}
                <span className="sr-only"> · {option}</span>
              </>
            }
            onChange={(value) => {
              tick(value);
              try {
                localStorage.setItem(key, value ? "seen" : "");
              } catch {}
            }}
          />
          <a
            href={"?view=appointments&immersive=1&area=" + group.page + "&example=" + id + "&state=" + index}
            target="_blank"
            rel="noreferrer"
            title="See in layout"
            aria-label={"View " + title + " in layout"}
          >
            <ArrowSquareOut size={17} />
          </a>
        </h3>
      )}
      {options.length > 1 && (
        <StatePicker
          label={title}
          options={indices.map((i) => options[i])}
          value={option}
          onChange={(v) => choose(indices.indexOf(options.indexOf(v)))}
        />
      )}
      <div className={styles.picker}>
        {options.length > 1 ? (
          <>
            <button
              className="agent-icon-btn agent-icon-btn-md"
              aria-label={"Previous " + title}
              onClick={() => choose(position - 1)}
            >
              <CaretLeft />
            </button>
            <FutureGlassSelect
              className={styles.select}
              subtle
              density="compact"
              fullWidth
              height={34}
              label={title + " starting example"}
              value={String(position)}
              options={indices.map((i, n) => ({ value: String(n), label: options[i] }))}
              onChange={(value) => choose(Number(value))}
            />
            <button
              className="agent-icon-btn agent-icon-btn-md"
              aria-label={"Next " + title}
              onClick={() => choose(position + 1)}
            >
              <CaretRight />
            </button>
          </>
        ) : (
          <span>{option}</span>
        )}
        <button
          className="agent-icon-btn agent-icon-btn-md"
          title="Restart this example"
          aria-label={"Reset " + title}
          onClick={() => choose(position)}
        >
          <ArrowCounterClockwise />
        </button>
      </div>
      {reason ? (
        <p className={styles.note}>No UI to show. {reason}</p>
      ) : (
        <div key={key + ":" + revision} className={styles.sample + " agent-reveal-in"}>
          <Renderer
            key={key + ":" + revision}
            id={id}
            index={index}
            option={option}
            jump={jump}
            layout={immersive}
          />
        </div>
      )}
    </section>
  );
}
export function AppointmentInspection({ id }: { id: string }) {
  const [index, select] = useState(0);
  const group = sections.find((g) => g.cards.some((c) => c.id === id));
  const card = group?.cards.find((c) => c.id === id);
  if (!group || !card) return null;
  return (
    <div className={styles.gallery}>
      <Example
        group={group}
        card={card}
        index={index}
        select={select}
        immersive={false}
        jump={(to) => {
          window.location.href = "?view=appointments#appointment-" + to;
        }}
      />
    </div>
  );
}
export function AppointmentGallery({
  initialArea,
  initialExample,
  initialState,
}: {
  initialArea?: string;
  initialExample?: string;
  initialState?: string;
}) {
  const { immersive } = useCanonicalEnv();
  const review = !immersive && (initialArea === "phase1" || initialArea === "phase3");
  const reviewStates = initialArea === "phase3" ? phase3States : phase1States;
  const groups = review
    ? sections.map((section) => ({ ...section, cards: section.cards.filter((card) => reviewStates[card.id]) }))
        .filter((section) => section.cards.length)
    : sections;
  // Older review links still lead to the equivalent client or operational example.
  let example = initialExample;
  let state = Number(initialState) || 0;
  if (example === "sale-people-appointments" || example === "sale-appointment-list") {
    const oldMode = example === "sale-people-appointments" && state > 0 ? state - 1 : state;
    example = oldMode === 1 ? "hub-coming-up" : oldMode === 2 ? "hub-to-dos" : "sale-contact-rows";
    state = 0;
  } else if (example === "sale-appointment-summary") {
    example = "sale-contact-rows";
    state += 1;
  }
  const group =
    sections.find((g) => g.cards.some((c) => c.id === example)) ??
    sections.find((g) => g.page === initialArea) ??
    sections[0];
  const card = group.cards.find((c) => c.id === example) ?? group.cards[0];
  const [states, setStates] = useState<Record<string, number>>(() => ({
    "sale-activity-history": 2,
    "sale-activity-notes": 2,
    ...(initialState !== undefined && card.options[state] ? { [card.id]: state } : {}),
  }));
  const [focused, focus] = useState(card.id);
  const [area, showArea] = useState(group.page);
  const selected = sections.find((g) => g.page === area) ?? sections[0];
  const current = selected.cards.find((c) => c.id === focused) ?? selected.cards[0];
  const shownState = states[current.id] ?? 0;
  useEffect(() => {
    if (!immersive) return;
    const url = new URL(location.href);
    url.searchParams.set("area", area);
    url.searchParams.set("example", current.id);
    url.searchParams.set("state", String(shownState));
    url.hash = "";
    history.replaceState(history.state, "", url);
  }, [area, current.id, shownState, immersive]);
  function jump(id: string) {
    const group = sections.find((g) => g.cards.some((c) => c.id === id));
    if (review && group && !reviewStates[id]) {
      location.assign(`?view=appointments&immersive=1&area=${group.page}&example=${id}&state=0`);
      return;
    }
    if (group) {
      showArea(group.page);
      if (immersive) focus(id);
    }
    requestAnimationFrame(() =>
      document.getElementById("appointment-" + id)?.scrollIntoView({ block: "center" }),
    );
  }
  return (
    <div className={styles.gallery} data-context={immersive}>
      <div className={styles.heading}>
        <h2 className="text-xl font-semibold">
          {review ? `Appointments · Phase ${initialArea === "phase3" ? 3 : 1}` : "Appointments"}
        </h2>
        <a
          href={
            immersive || review
              ? "?view=appointments"
              : "?view=appointments&immersive=1&area=sale&example=sale-contact-rows&state=0"
          }
        >
          {immersive || review ? "All components" : "View in context"} <ArrowSquareOut />
        </a>
      </div>
      <nav aria-label="Appointment sections">
        {!review && !immersive && <a href="?view=appointments&area=phase1">Phase 1 review</a>}
        {!review && !immersive && <a href="?view=appointments&area=phase3">Phase 3 review</a>}
        {groups.map((g) => (
          <a
            href={"#appointments-" + g.page}
            aria-current={immersive && area === g.page ? "page" : undefined}
            onClick={(e) => {
              if (immersive) e.preventDefault();
              showArea(g.page);
              focus("");
            }}
            key={g.page}
          >
            {g.label}
          </a>
        ))}
      </nav>
      {groups
        .filter((g) => !immersive || g.page === area)
        .map((group) => (
          <section key={group.page} id={"appointments-" + group.page} className={styles.group}>
            <div className={styles.heading}>
              <h2 className="text-lg font-semibold">{group.label}</h2>
              {immersive && (
                <FutureGlassSelect
                  label="Example"
                  className={styles.select}
                  density="compact"
                  fullWidth
                  options={group.cards.map((c) => ({ value: c.id, label: c.title }))}
                  value={group.cards.find((c) => c.id === focused)?.id ?? group.cards[0].id}
                  onChange={focus}
                />
              )}
            </div>
            <div className={styles.grid}>
              {(immersive ? [group.cards.find((c) => c.id === focused) ?? group.cards[0]] : group.cards).map(
                (card) => (
                  <Example
                    key={card.id}
                    group={group}
                    card={card}
                    visibleStates={review ? reviewStates[card.id] : undefined}
                    index={review && !reviewStates[card.id].includes(states[card.id]) ? reviewStates[card.id][0] : states[card.id] ?? 0}
                    select={(i) => setStates((old) => ({ ...old, [card.id]: i }))}
                    jump={jump}
                    immersive={immersive}
                  />
                ),
              )}
            </div>
          </section>
        ))}
    </div>
  );
}
