"use client";
import { createContext, useContext, useState, useEffect, useRef, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { Play, CaretRight, X } from "@phosphor-icons/react";
import { greetingFirstName } from "@/lib/contacts/displayName";
import { Button } from "@/components/ui/Button";
import { AnimatedTick } from "@/components/ui/AnimatedTick";
import { loadWelcome, checkpointWelcome, welcomeAddresses } from "@/app/actions/welcome-journey";
import { welcomePreview, welcomeTest } from "@/app/actions/welcome-examples";
import { isSetup, type WelcomeContext, type WelcomeIntent } from "@/lib/welcome/model";
import type { StageActions } from "./WelcomeFrame";
import styles from "./WelcomeProvider.module.css";

const WelcomeFrame = dynamic(() => import("./WelcomeFrame"), { ssr: false });
type Entry = Extract<WelcomeIntent, { kind: "memo" | "manual" }>;
type Receipt = { id: string; address: string; chainFailed: boolean; mos: boolean };
type Flow = {
  account: WelcomeContext | null;
  resume: (filmOnly?: boolean) => void;
  take: () => Entry | null;
  created: (receipt: Receipt) => Promise<void>;
  receipt: Receipt | null;
  dismiss: () => void;
  busy: boolean;
  message: string;
  active: boolean;
};
const Context = createContext<Flow | null>(null);
export const useWelcomeFlow = () => useContext(Context);
const handoff = "/agent/transactions/new";
const hub = "/agent/hub";
function Loading({ failed, retry, leave }: { failed: boolean; retry: () => void; leave: () => void }) {
  return (
    <div className={styles.recover} role="status">
      {failed ? (
        <>
          <h2>We couldn’t open your welcome</h2>
          <p>You can come back to it from your Hub.</p>
          <Button onClick={retry}>Try again</Button>
          <Button variant="ghost" onClick={leave}>
            Close
          </Button>
        </>
      ) : (
        <div className={styles.waiting}>
          <img src="/welcome/tsp-mark.svg" width="54" height="54" alt="TSP" />
          <span>Preparing your welcome…</span>
          <Button variant="ghost" onClick={leave}>
            Continue later
          </Button>
        </div>
      )}
    </div>
  );
}
function Overlay({
  actions,
  start,
  close,
  notice,
  busy,
}: {
  actions: StageActions;
  start: string;
  close: () => void;
  notice: string;
  busy: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [failed, fail] = useState(false);
  const [loaded, ready] = useState(false);
  useEffect(() => {
    if (failed || loaded) return;
    const timeout = setTimeout(() => fail(true), 18000);
    return () => clearTimeout(timeout);
  }, [failed, loaded]);
  useEffect(() => {
    const el = dialog.current!;
    const previous = document.body.style.overflow;
    let cancelled = false;
    let settle: number | undefined;
    const open = () => {
      if (cancelled || el.open) return;
      el.showModal();
      document.body.style.overflow = "hidden";
    };

    // The frame can load in parallel. A native dialog sits above every
    // z-index, so wait for the real pen stroke before opening it.
    const arrival = document.querySelector<HTMLElement>("html[data-tsp-arrival] [data-workspace-arrival]");
    const tick = arrival?.querySelector("[data-ink]")?.getAnimations?.()[0];
    if (arrival?.dataset.intro === "true") el.dataset.continuation = "";
    let fallback: number | undefined;
    if (tick) {
      fallback = window.setTimeout(open, 2600);
      tick.finished.then(() => {
        if (!cancelled) settle = window.setTimeout(open, 160);
      }, open);
    } else {
      open();
    }
    return () => {
      cancelled = true;
      window.clearTimeout(settle);
      window.clearTimeout(fallback);
      if (el.open) {
        if (el.hasAttribute("data-continuation")) delete document.documentElement.dataset.tspArrival;
        el.close();
        document.body.style.overflow = previous;
      }
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-label="Welcome to TSP"
      className={styles.overlay}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && event.currentTarget.hasAttribute("data-continuation")) {
          delete document.documentElement.dataset.tspArrival;
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      {(!loaded || failed) && (
        <Loading
          failed={failed}
          retry={() => {
            ready(false);
            fail(false);
          }}
          leave={close}
        />
      )}
      {!failed && (
        <WelcomeFrame
          actions={actions}
          start={start}
          onLoaded={() => ready(true)}
          onError={() => fail(true)}
        />
      )}
      {(notice || busy) && (
        <div className={styles.status} role="status">
          {notice || "Just a moment…"}
        </div>
      )}
    </dialog>
  );
}
export function WelcomeProvider({
  children,
  initial,
  enabled,
}: {
  children: ReactNode;
  initial: WelcomeContext | null;
  enabled: boolean;
}) {
  const router = useRouter(),
    path = usePathname();
  const entry = useRef<Entry | null>(null),
    lock = useRef(false);
  const [account, setAccount] = useState(initial);
  const [active, show] = useState<"first" | "replay" | null>(() =>
    initial && initial.step !== "complete" && !initial.deferred && path === hub ? "first" : null,
  );
  const [receipt, display] = useState<Receipt | null>(null);
  const [message, report] = useState(""),
    [busy, wait] = useState(false),
    [generation, restart] = useState(0);

  const mask = useRef(initial?.mask ?? 0);
  useEffect(() => {
    if (path !== handoff && path !== hub) entry.current = null;
  }, [path]);
  if (!enabled) return children;
  const replay = active === "replay";
  function locked(value: boolean) {
    lock.current = value;
    wait(value);
  }
  async function resume(filmOnly = false) {
    if (lock.current || active) return;
    locked(true);
    report("");
    try {
      const fresh = await loadWelcome();
      if (!fresh || (!filmOnly && fresh.step === "complete")) {
        setAccount(fresh);
        report("The welcome is no longer available for this account.");
        return;
      }
      setAccount(fresh);
      mask.current = fresh.mask;
      show(filmOnly ? "replay" : "first");
    } catch {
      report("We couldn’t open the welcome. Please try again.");
    } finally {
      locked(false);
    }
  }
  async function leave(intent: WelcomeIntent, value?: number) {
    if (!account || lock.current) return;
    if (replay) {
      show(null);
      report("");
      return;
    }
    locked(true);
    report("");
    const step =
      intent.kind === "later"
        ? "later"
        : intent.kind === "hub"
          ? "complete"
          : intent.kind === "client"
            ? "client"
            : "sale";
    try {
      if (!(await checkpointWelcome(account.workspace, step, value))) {
        const current = await loadWelcome();
        if (current?.step === "complete" && current.workspace === account.workspace) {
          show(null);
          setAccount(current);
          return;
        }
        throw Error();
      }
      setAccount(
        (current) =>
          current && {
            ...current,
            step: step === "later" ? current.step : step,
            deferred: true,
            mask: value ?? mask.current,
          },
      );
      if (intent.kind === "memo" || intent.kind === "manual") {
        entry.current =
          intent.kind === "memo"
            ? {
                kind: "memo",
                file: new File([intent.file], intent.file.name, {
                  type: intent.file.type,
                  lastModified: intent.file.lastModified,
                }),
              }
            : intent;
        router.push(handoff);
      } else if (intent.kind === "client") router.push("/agent/clients");
      show(null);
    } catch {
      if (intent.kind === "later") {
        show(null);
        report("We couldn’t save your place. You can retry from here.");
      } else report("We couldn’t save your place. Try again.");
    } finally {
      locked(false);
    }
  }
  function take() {
    if (!account || path !== handoff) return null;
    const current = entry.current;
    entry.current = null;
    return current;
  }
  async function created(r: Receipt) {
    if (!account) return;
    display(r);
    // The create action has already succeeded. A lost acknowledgement must
    // never invite the user to submit this property a second time.
    setAccount({ ...account, step: "complete" });
    report("");
    try {
      if (!(await checkpointWelcome(account.workspace, "complete"))) throw Error();
    } catch {
      report("Your file is saved. We couldn’t close setup yet.");
    }
    router.replace(hub);
  }
  const close = () => {
    if (!lock.current) void leave({ kind: "later" }, account?.step === "choices" ? mask.current : undefined);
  };
  function stage(ctx: WelcomeContext): StageActions {
    const manage = isSetup(ctx.kind) && !replay;
    const org = ctx.kind === "owner" || ctx.kind === "team";
    return {
      identity: {
        org,
        name: ctx.name,
        first: greetingFirstName(ctx.name),
        company: ctx.company,
        logoUrl: ctx.logoUrl,
        logoTile: ctx.logoTile,
        role: org ? "owner" : "director",
      },
      manage,
      mask: ctx.mask,
      replay,
      firstClient: ctx.firstClient,
      needsClientFee: ctx.needsClientFee,
      offer: ctx.offer,
      verified: ctx.verified,
      accountEmail: ctx.accountEmail,
      greeting: replay
        ? "See how reminders, replies and your Hub work together."
        : manage
          ? undefined
          : ctx.kind === "linked"
            ? "Your progressor manages the follow-ups. Here’s how to keep track."
            : "See how your team keeps sales moving, from reminders to replies.",
      outro: manage ? undefined : "Your team’s settings stay as they are.",
      leave,
      preview: welcomePreview,
      test: welcomeTest,
      lookup: welcomeAddresses,
      restart: () => restart((n) => n + 1),
      draft: (value) => {
        if (!manage) return;
        mask.current = value;
        void checkpointWelcome(ctx.workspace, "draft", value).catch(() => false);
      },
      confirm: async (value) => {
        if (!manage || lock.current) return false;
        lock.current = true;
        try {
          const ok = await checkpointWelcome(ctx.workspace, "confirm", value);
          if (ok) {
            mask.current = value;
            setAccount({ ...ctx, mask: value, liveMask: value, step: "start" });
            report("");
          }
          return ok;
        } finally {
          lock.current = false;
        }
      },
    };
  }
  const view =
    replay || account?.step === "intro" ? "#intro" : account?.step === "choices" ? "#choices" : "#start";
  return (
    <Context.Provider
      value={{
        account,
        resume,
        take,
        created,
        receipt,
        dismiss: () => {
          display(null);
          report("");
        },
        busy,
        message,
        active: !!active,
      }}
    >
      {children}
      {account && active && (
        <Overlay
          key={generation}
          actions={stage(account)}
          start={view}
          close={close}
          notice={message}
          busy={busy}
        />
      )}
    </Context.Provider>
  );
}
export function WelcomeReplay() {
  const flow = useWelcomeFlow();
  return (
    flow && (
      <>
        <Button size="sm" variant="ghost" disabled={flow.busy} onClick={() => flow.resume(true)}>
          <Play />
          Replay welcome
        </Button>
        {flow.message && !flow.active && <p role="status">{flow.message}</p>}
      </>
    )
  );
}
export function WelcomeHub() {
  const flow = useWelcomeFlow(),
    router = useRouter();
  if (!flow || flow.active) return null;
  const { account, receipt: r } = flow;
  if (r)
    return (
      <WelcomeReceipt
        receipt={r}
        close={flow.dismiss}
        open={() =>
          router.push(
            "/agent/transactions/" +
              encodeURIComponent(r.id) +
              (r.mos ? "?mosConfirmed=1" : "?newFile=1") +
              (r.chainFailed ? "&chainSetupFailed=1" : ""),
          )
        }
        notice={flow.message}
      />
    );
  if (!account || account.step === "complete") return null;
  return (
    <ContinueWelcome account={account} resume={() => flow.resume()} busy={flow.busy} notice={flow.message} />
  );
}
export function ContinueWelcome({
  account,
  resume,
  busy,
  notice,
}: {
  account: Pick<WelcomeContext, "step" | "kind">;
  resume: () => void;
  busy?: boolean;
  notice?: string;
}) {
  return (
    <section className={styles.resume}>
      <button onClick={resume} disabled={busy}>
        <span>
          <strong>
            {account.step === "client" ? "Continue setting up your first sale" : "Continue your welcome"}
          </strong>
          <small>
            {notice ||
              (["sale", "start", "client"].includes(account.step)
                ? "Add your first sale or review your choices."
                : isSetup(account.kind)
                  ? "Check your email choices before adding a sale."
                  : "See how your team keeps sales moving.")}
          </small>
        </span>
        <CaretRight />
      </button>
    </section>
  );
}
export function WelcomeReceipt({
  receipt: r,
  close,
  open,
  notice,
}: {
  receipt: Receipt;
  close: () => void;
  open: () => void;
  notice?: string;
}) {
  return (
    <section className={styles.resume} aria-label="First sale">
      <button onClick={open}>
        <span className={styles.mark}>
          <AnimatedTick size={24} />
        </span>
        <span role="status">
          <strong>{r.address} is on your Hub</strong>
          <small>
            {r.chainFailed
              ? "Your sale is saved. Open the file to finish setting up the chain."
              : notice || "Open the file to check your next milestones and contacts."}
          </small>
        </span>
        <CaretRight />
      </button>
      <button aria-label="Dismiss first sale confirmation" onClick={close}>
        <X />
      </button>
    </section>
  );
}
