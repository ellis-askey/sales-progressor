"use client";
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { revealTheme } from "@/components/ui/theme-reveal";
import { ArrowLeft, ArrowCounterClockwise, Moon, Sun, CaretDown, ListChecks } from "@phosphor-icons/react";
import { WelcomeReceipt, ContinueWelcome } from "@/components/welcome/WelcomeProvider";
import { FirstSaleReview } from "@/components/welcome/FirstSaleReview";
import WelcomeFrame, { type StageActions } from "@/components/welcome/WelcomeFrame";
import { reviewParts } from "./WelcomeFixtures";
import letters from "./welcome-samples.json";
import styles from "./WelcomeGallery.module.css";

const chapters = [
  ["register", "Full walkthrough"],
  ["intro", "Welcome film"],
  ["agency-email", "Agency email"],
  ["progression-email", "Progression email"],
  ["deadline", "Deadline to Hub"],
  ["handover", "Overdue chase"],
  ["choices", "Email choices"],
  ["exchange", "First exchange free"],
  ["start", "First sale"],
  ["standard", "First sale without offer"],
  ["memo", "Memorandum"],
  ["postcode", "Postcode"],
  ["progressor", "Progression business"],
  ["fee", "Client fee needed"],
  ["team", "Invited team member"],
  ["linked", "Managed by a progressor"],
  ["replay", "Replay from Help"],
  ["deferred", "Finish later"],
  ["final", "Live sale check"],
  ["receipt", "Hub confirmation"],
  ["desk", "Frame review"],
  ["end", "Sale review & Hub"],
] as const;
// Use the film's own frame review so these stops play both ways and survive refresh.
const stops: Partial<Record<string, number>> = {
  "agency-email": 1216,
  "progression-email": 1216,
  deadline: 1944,
  end: 4040,
};
export function WelcomeGallery() {
  const [query, setQuery] = useState<URLSearchParams | null>(null);
  const [deferred, setDeferred] = useState({ org: false, mask: 31 });
  const [key, restart] = useState(0),
    [failed, fail] = useState(false);
  useEffect(() => setQuery(new URLSearchParams(location.search)), []);
  if (!query) return null;
  const chapter = query.has("f") && !query.has("chapter") ? "desk" : query.get("chapter") || "register";
  const stop = Object.hasOwn(stops, chapter) ? stops[chapter] : undefined;
  const org = chapter === "progressor" || chapter === "fee" ||
    (query.has("who") ? query.get("who") === "company" : chapter === "progression-email"),
    dark = query.get("night") === "1";
  const desk = chapter === "desk" || stop !== undefined;
  const review = new URLSearchParams(query);
  if (stop !== undefined && !review.has("f")) review.set("f", String(stop));
  if (org) review.set("who", "company");
  function reset() {
    fail(false);
    restart((x) => x + 1);
  }
  function open(ch: string, night = dark, resume = false) {
    const params = new URLSearchParams({ view: "welcome", chapter: ch, night: night ? "1" : "0" });
    if (resume || (ch === chapter && query?.has("resume"))) params.set("resume", "1");
    if ((resume && deferred.org) || (ch === chapter && org)) params.set("who", "company");
    if (ch === chapter && desk && query?.has("f")) params.set("f", query.get("f")!);
    history.replaceState(history.state, "", "?" + params);
    setQuery(params);
    reset();
  }
  function persist(url: string) {
    const params = new URL(url).searchParams;
    params.set("view", "welcome");
    params.set("chapter", chapter);
    history.replaceState(history.state, "", "?" + params);
  }
  function changeTheme(night: boolean) {
    // Keep the current take, unsaved choices and frame when reviewing both themes.
    const params = new URLSearchParams(location.search);
    params.set("night", night ? "1" : "0");
    history.replaceState(history.state, "", "?" + params);
    setQuery(params);
  }
  const short = chapter === "team" || chapter === "linked" || chapter === "replay";
  const actions: StageActions = {
    fixture: true,
    fixtures: reviewParts,
    letters,
    mask: query.has("resume") ? deferred.mask : 31,
    offer: chapter !== "standard",
    needsClientFee: chapter === "fee",
    manage: !short,
    replay: chapter === "replay",
    firstClient: org,
    greeting:
      chapter === "linked"
        ? "Your progressor manages the follow-ups. Here’s how to keep track."
        : chapter === "team"
          ? "See how your team keeps sales moving, from reminders to replies."
          : chapter === "replay"
            ? "See how reminders, replies and your Hub work together."
            : undefined,
    outro: short ? "Your team’s settings stay as they are." : undefined,
    identity: {
      name: "Ellis Askey",
      first: "Ellis",
      company: org ? "Orchard Progression" : "Rose & Vale",
      role: org ? "owner" : "director",
      org,
    },
    leave: (intent, mask) => {
      if (intent.kind === "later") setDeferred({ mask: mask ?? 31, org: actions.identity.org });
      open(intent.kind === "later" ? "deferred" : "intro");
    },
    restart: reset,
  };
  return (
    <main id="welcome-journey" className={styles.studio} data-theme={dark ? "dark" : "light"}>
      <nav aria-label="Welcome review">
        <a href="/dev/canonical" title="Back to Canonical" aria-label="Back to Canonical">
          <ArrowLeft />
        </a>
        <label>
          <select aria-label="Review a scene" value={chapter} onChange={(e) => open(e.target.value)}>
            {chapters.map(([value, name]) => (
              <option value={value} key={value}>
                {name}
              </option>
            ))}
          </select>
          <CaretDown size={14} />
        </label>
        <span>Sample data only</span>
        <a href="/dev/canonical?view=first-run" aria-label="First sale states" title="First sale states">
          <ListChecks size={19} />
        </a>
        <button aria-label="Switch review theme" onClick={(event) =>
          revealTheme(event.currentTarget, () => flushSync(() => changeTheme(!dark)))}>
          {dark ? <Sun /> : <Moon />}
        </button>
        <button aria-label="Replay scene" onClick={reset}>
          <ArrowCounterClockwise />
        </button>
      </nav>
      {["receipt", "final", "deferred"].includes(chapter) ? (
        <section className={styles.ending}>
          {chapter === "final" ? (
            <FirstSaleReview
              sale={{
                address: "14 Rose Lane, Pinner, HA5 3QP",
                price: 62500000,
                buyer: "Alex Taylor",
                seller: "Sam Morgan",
                offer: true,
                mask: 31,
                organisation: false,
                external: false,
                chain: true,
              }}
              onConfirm={() => open("receipt")}
              close={() => open("start")}
            />
          ) : chapter === "receipt" ? (
            <WelcomeReceipt
              receipt={{ address: "14 Rose Lane", id: "preview", chainFailed: false, mos: true }}
              close={() => open("intro")}
              open={() => open("end")}
            />
          ) : (
            <ContinueWelcome
              account={{ step: "choices", kind: deferred.org ? "owner" : "agency" }}
              resume={() => open("choices", dark, true)}
            />
          )}
        </section>
      ) : failed ? (
        <button onClick={reset}>Couldn’t load the welcome. Try again</button>
      ) : (
        <WelcomeFrame
          key={key}
          actions={actions}
          start={desk ? "#review" : ["standard", "fee"].includes(chapter) ? "#start" : "#" + chapter}
          dark={dark}
          review={desk ? review.toString() : undefined}
          persist={persist}
          onThemeChange={changeTheme}
          onError={() => fail(true)}
        />
      )}
    </main>
  );
}
