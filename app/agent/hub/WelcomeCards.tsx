"use client";
import {
  useState,
  useEffect,
  useMemo,
  type ReactNode,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { PhoneStep } from "./PhoneStep";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CaretRight,
  CheckCircle,
  Circle,
  Plus,
  X,
} from "@phosphor-icons/react";
import {
  EmptyStateHero,
  EmptyStateLayout,
} from "@/components/agent/empty-state/EmptyState";
import { useDemoExplore } from "@/components/transactions-v2/useDemoExplore";
import { buttonClasses } from "@/components/arc/button/button";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { InitialSchedule } from "@/components/focus/client-care/Schedule";
import { changeCare } from "@/app/actions/client-care";
import { WeatherColumn } from "@/app/dev/components/align/hub/WeatherCard";
import type { WeatherViewState } from "@/lib/weather/types";
import { setUserWeatherPostcode } from "@/app/actions/user-weather";
import {
  applyAgreedTokens,
  type Theme,
} from "@/app/dev/components/align/standards";
import { CombinedAttentionCard } from "@/app/dev/components/align/hub/CombinedAttentionCard";
import {
  REMINDERS,
  SURVEYS,
  ENQUIRIES,
  makeSimCallbacks,
} from "@/app/dev/components/align/hub/fixtures";
import {
  HubOperationalSection,
  ORDER,
} from "@/components/hub/HubOperationalSection";
import { CHECK_FILES, fixtureRows } from "@/components/hub/check-examples";
import { PipelineBand } from "@/app/dev/components/align/hub/lower/LowerWorkspace";
import { samplePipeline } from "@/app/dev/canonical/hub-lower-fixtures";
import "@/components/focus/client-care/care.css";
import "./welcome.css";

type Props = {
  preview?: {
    explore: () => void;
    schedule: (days:number) => void;
    location: (postcode:string|null) => void;
  };
  userId: string;
  greeting: string;
  action: { title: string; href: string } | null;
  steps: { title: string; href?: string; done: boolean; phone?: boolean }[];
  demo: boolean;
  agenda: ReactNode;
  care: { day: string; interval: number } | null;
  weather: WeatherViewState;
  postcode: string | null;
};
const sampleHref = "#hub-examples";
const reminders = REMINDERS.slice(0, 3).map((r) => ({
  ...r,
  href: sampleHref,
}));
const surveys = SURVEYS.map((r) => ({ ...r, href: sampleHref }));
const enquiries = ENQUIRIES.map((r) => ({ ...r, href: sampleHref }));
const queues = ORDER.map((queue, i) => ({
  queue,
  availability: "ready" as const,
  rows: fixtureRows(queue, 2, "Self-managed agency").map((r) => ({
    ...r,
    fileDetails: "Sample sale",
  })),
  initiallyOpen: i === 0,
}));
const pipeline = samplePipeline("Populated", true);
function Examples({ restart }: { restart: () => void }) {
  const feedback = useShellFeedback();
  const cb = useMemo(() => makeSimCallbacks({ mode: "succeed" }), []);
  function intercept(e: MouseEvent) {
    if (!(e.target instanceof Element) || !e.target.closest("a")) return;
    e.preventDefault();
    e.stopPropagation();
    feedback.publish({
      kind: "info",
      title: "Example only",
      detail: "Your own sales will open here.",
    });
  }
  return (
    <div
      className="hwelcome-stack hwelcome-samples"
      onClickCapture={intercept}
      onAuxClickCapture={intercept}
    >
      <div className="hw-col-main">
        <CombinedAttentionCard
          attention={reminders}
          surveys={surveys}
          enquiries={enquiries}
          cb={cb}
          preview
        />
      </div>
      <HubOperationalSection
        simulateNavigation
        onRetry={restart}
        files={CHECK_FILES}
        queues={queues}
        onAction={async () => ({ ok: true })}
      />
      <div className="lw">
        <PipelineBand p={pipeline} previewHref={sampleHref} />
      </div>
    </div>
  );
}

export function WelcomeCards({
  userId,
  greeting,
  action,
  steps,
  demo,
  agenda,
  care,
  weather,
  postcode,
  preview,
}: Props) {
  const { launch, node } = useDemoExplore({ glass: true });
  const feedback = useShellFeedback();
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>("sunset");
  const [reset, replay] = useState(0);
  const [busy, setBusy] = useState(false);
  const [hidden, hide] = useState(false);
  const key = "hub-welcome-setup:" + userId;
  useEffect(() => {
    try {
      if(!preview) hide(localStorage.getItem(key) === "1");
    } catch {}
    const root = document.documentElement;
    const sync = () =>
      setTheme(
        root.dataset.theme === "dark" || root.dataset.night === "true"
          ? "dark"
          : "sunset",
      );
    sync();
    const watch = new MutationObserver(sync);
    watch.observe(root, {
      attributes: true,
      attributeFilter: ["data-theme", "data-night"],
    });
    return () => watch.disconnect();
  }, [key]);
  function toggle() {
    hide(!hidden);
    if(preview) return;
    try {
      localStorage.setItem(key, hidden ? "0" : "1");
    } catch {}
  }
  const [added, setAdded] = useState(false);
  const done = steps.filter((s) => s.done || (s.phone && added)).length;
  const setup = (
    <section className="hwelcome-setup fg-surface">
      <div className="hwelcome-line">
        <h2>{done === steps.length ? "You're set up" : "Finish setting up"}</h2>
        <button aria-label="Hide setup" onClick={toggle}>
          <X size={16} />
        </button>
      </div>
      <div className="hwelcome-line">
        <div
          className="hwelcome-progress"
          role="progressbar"
          aria-label="Account setup"
          aria-valuenow={done}
          aria-valuemin={0}
          aria-valuemax={steps.length}
        >
          <div style={{ transform: "scaleX(" + done / steps.length + ")" }} />
        </div>
        <small>
          {done} of {steps.length}
        </small>
      </div>
      {steps.map((step) => {
        if (step.phone)
          return (
            <PhoneStep
              key="phone" preview={!!preview}
              saved={step.done || added}
              complete={() => setAdded(true)}
            />
          );
        const label = (
          <>
            {step.done ? (
              <CheckCircle weight="fill" size={19} />
            ) : (
              <Circle size={19} />
            )}
            <span>{step.title}</span>
          </>
        );
        return step.done || !step.href ? (
          <div key={step.title} className="hwelcome-step">
            {label}
          </div>
        ) : (
          <Link key={step.title} href={step.href} className="hwelcome-step">
            {label}
            <CaretRight size={14} />
          </Link>
        );
      })}
    </section>
  );
  async function save(interval: number) {
    if (!care || busy) return;
    setBusy(true);
    const progress = feedback.publish({ title: "Saving schedule" });
    try {
      if(preview) preview.schedule(interval);
      else await changeCare({ interval, prior: care.interval });
      progress.succeed("Contact schedule saved");
      if(!preview) router.refresh();
    } catch {
      router.refresh();
      progress.fail("Couldn’t save. Check the latest schedule and try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div
      className="hwelcome"
      data-appearance="futureglass"
      data-setup={hidden ? "hidden" : "open"}
    >
      <EmptyStateLayout
        ghost="hub"
        aside={setup}
        inline={setup}
        hero={
          <EmptyStateHero
            title={
              <span role="heading" aria-level={1}>
                {greeting}
              </span>
            }
            subtext={
              action
                ? action.href === "/agent/clients"
                  ? "Start with the agency you’re progressing sales for. You can add their first sale next."
                  : "Add your first sale and your Hub will begin tracking reminders, key dates and client updates."
                : "Once you have a sale to work on, your reminders and key dates will appear here."
            }
            cta={
              <>
                {action && (
                  <Link
                    className={buttonClasses({ variant: "primary" })}
                    href={action.href}
                  >
                    <Plus size={16} />
                    {action.title}
                  </Link>
                )}
                {demo ? (
                  <button className="hwelcome-link" onClick={() => preview ? preview.explore() : launch()}>
                    Explore demo
                    <CaretRight />
                  </button>
                ) : (
                  <a className="hwelcome-link" href={sampleHref}>
                    Try an example
                    <CaretRight />
                  </a>
                )}
                {hidden && (
                  <button className="hwelcome-link" onClick={toggle}>
                    Show setup
                    <CaretRight />
                  </button>
                )}
              </>
            }
          />
        }
      />
      {demo && !preview && node}
      <div
        className="hwelcome-grid"
        style={applyAgreedTokens(theme) as CSSProperties}
      >
        <section id="hub-examples">
          <div className="hwelcome-line">
            <h2>Try the Hub with sample sales</h2>
          </div>
          <Examples key={reset} restart={() => replay((v) => v + 1)} />
        </section>
        <section>
          <div className="hwelcome-line">
            <h2>Your workspace</h2>
          </div>

          <div className="hwelcome-stack">
            {agenda}
            {care && (
              <div
                className="cc-page"
                data-appearance="futureglass"
                data-fg-neutral=""
              >
                <InitialSchedule
                  key={care.interval}
                  {...care}
                  busy={busy}
                  save={save}
                />
              </div>
            )}
            <WeatherColumn
              inlineSetup
              state={weather}
              currentPostcode={postcode}
              onRetry={() => router.refresh()}
              onSaveLocation={async (pc) => {
                const h = feedback.publish({
                  title: "Saving weather location",
                });
                try {
                  if(preview){
                    preview.location(pc);
                    h.succeed("Example forecast updated");
                    return {ok:true};
                  }
                  const r = await setUserWeatherPostcode(pc);
                  if (r.ok) {
                    h.succeed(
                      pc
                        ? "Weather location saved"
                        : "Weather location cleared",
                    );
                    router.refresh();
                    return { ok: true };
                  }
                  h.remove();
                  return { ok: false, error: r.error };
                } catch {
                  h.remove();
                  return {
                    ok: false,
                    error: "Couldn't save location. Try again.",
                  };
                }
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
