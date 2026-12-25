"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle,
  CaretRight,
  Pause,
  Users,
} from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/ui/Avatar";
import { CompactEmpty } from "@/components/futureglass/states";
import {
  useState,
  useRef,
  useEffect,
  useId,
  lazy,
  Suspense,
  Fragment,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/lib/motion/use-reduced-motion";
import { CaretLeft, CaretDown } from "@phosphor-icons/react";
import { readHubCareSide } from "@/app/actions/client-care";
import {
  type CareBook,
  type Side,
  today,
  assess,
} from "@/components/focus/client-care/care";
import "@/components/focus/client-care/care.css";
const Faces = lazy(() =>
  import("@/components/focus/client-care/ClientCare").then((m) => ({
    default: m.Faces,
  })),
);
const Workspace = lazy(() =>
  import("@/components/focus/client-care/ClientCare").then((m) => ({
    default: m.Workspace,
  })),
);
const CareEmail = lazy(() =>
  import("@/components/focus/client-care/CareEmail").then((m) => ({
    default: m.CareEmail,
  })),
);
import {
  clientCareSummary,
  type ClientCareSummary,
} from "./client-care-summary";
import "./hub-client-care.css";

function RetryCare() {
  const router = useRouter();
  return (
    <button type="button" onClick={() => router.refresh()}>
      Try again
    </button>
  );
}
export function HubClientCare({
  data: source,
  sample,
  scenario,
  previewIntro,
  preview = false,
  retry,
}: {
  sample?: Side[];
  scenario?: string;
  previewIntro?: (
    row: Side,
  ) => import("@/app/actions/intro-call").IntroCallData;
  data?: ClientCareSummary | null;
  preview?: boolean;
  retry?: () => void;
}) {
  const [rows, setRows] = useState(sample);
  const [live, setLive] = useState(source);
  const data = rows
    ? clientCareSummary({ day: today, interval: 5, rows })
    : live;
  const loading = data === undefined;
  const total = data ? data.overdue + data.today : 0;
  const path = preview
    ? "/dev/canonical?view=client-care&immersive=1"
    : "/agent/focus";
  const paused = data?.total && data.total === data.paused;
  const destination =
    preview || total || !data?.total
      ? path
      : path + (paused ? "?view=paused" : "?view=upcoming");
  const counts = data
    ? [
        data.overdue && data.overdue + " overdue",
        data.today && data.today + " due today",
      ]
        .filter(Boolean)
        .join(", ")
    : "";
  const [offset, page] = useState(0);
  const [selected, choose] = useState<string | null>(null);
  const [loaded, load] = useState<CareBook | null>();
  const [retryKey, bump] = useState(0);
  const [notice, say] = useState<{ text: string; undo?: () => void }>();
  const [drafts, setDrafts] = useState<Side[]>([]);
  const [active, setActive] = useState<Side["id"] | null>(null);
  const editDetails = useRef<(() => void) | null>(null);
  const guard = useRef<((action: () => void) => void) | null>(null);
  const reduced = useReducedMotion();
  const [leaving, leave] = useState<string>();
  const previous = useRef(live);
  const items = data?.items ?? [];
  const start = Math.min(offset, Math.floor(Math.max(0, total - 1) / 3) * 3);
  const shown = items.slice(start, start + 3);
  const sampleRow = rows?.find((r) => String(r.id) === selected);
  const contact = sampleRow ?? loaded?.rows[0];
  const failures = scenario === "Save failure";
  function navigate(action: () => void) {
    if (leaving) return;
    if (guard.current) guard.current(action);
    else action();
  }
  function pick(id: string | null) {
    if (id !== selected) load(undefined);
    choose(id);
    bump(0);
  }
  function advance(index: number, queue: typeof items) {
    follow.current = true;
    const next = Math.min(index, queue.length - 1);
    page(Math.max(0, Math.floor(next / 3) * 3));
    pick(queue[next]?.id ?? null);
  }
  useEffect(() => {
    if (rows || source === live) return;
    if (
      !reduced &&
      selected &&
      source &&
      live?.items.some((i) => i.id === selected) &&
      !source.items.some((i) => i.id === selected)
    ) {
      leave(selected);
      const timer = setTimeout(() => {
        leave(undefined);
        setLive(source);
      }, 390);
      return () => clearTimeout(timer);
    }
    leave(undefined);
    setLive(source);
  }, [source, live, rows, selected, reduced]);
  useEffect(() => {
    if (!selected || rows) return;
    let cancelled = false;
    const old = previous.current?.items ?? [];
    previous.current = live;
    const index = items.findIndex((i) => i.id === selected);
    if (index < 0) {
      advance(
        Math.max(
          0,
          old.findIndex((i) => i.id === selected),
        ),
        items,
      );
      return;
    }
    page(Math.floor(index / 3) * 3);
    readHubCareSide(selected)
      .then((book) => {
        if (!cancelled)
          load(
            book &&
              ["Due today", "Overdue"].includes(
                assess(book.rows[0], book.interval, book.day).state,
              )
              ? book
              : null,
          );
      })
      .catch(() => {
        if (!cancelled) load(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, live, retryKey, rows]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => say(undefined), 7000);
    return () => clearTimeout(timer);
  }, [notice]);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function save(row: Side, text: string) {
    if (!rows) return;
    const before = rows.find((r) => r.id === row.id);
    if (!before) return;
    const updated = rows.map((r) => (r.id === row.id ? row : r));
    const queue = clientCareSummary({
      rows: updated,
      day: today,
      interval: 5,
    }).items;
    const index = queue.findIndex((i) => i.id === String(row.id));
    const remove = index < 0 && selected === String(row.id);
    const schedule =
      before.events === row.events && before.people === row.people;
    const finish = () => {
      leave(undefined);
      setRows(updated);
      if (remove)
        advance(
          items.findIndex((i) => i.id === selected),
          queue,
        );
      else if (selected) {
        const at = queue.findIndex((i) => i.id === selected);
        if (at >= 0) page(Math.floor(at / 3) * 3);
      }
      say({
        text,
        undo: schedule
          ? () =>
              navigate(() => {
                setRows((current) =>
                  current?.map((r) => (r.id === before.id ? before : r)),
                );
                page(start);
                pick(String(before.id));
                say({ text: "Change undone" });
              })
          : undefined,
      });
    };
    if (remove && !reduced) {
      leave(selected);
      timer.current = setTimeout(finish, 390);
    } else finish();
  }
  function compose(row: Side) {
    setDrafts((list) =>
      list.some((item) => item.id === row.id) ? list : [...list, row],
    );
    setActive(row.id);
  }
  const retryDetails = () => {
    load(undefined);
    bump((k) => k + 1);
  };
  const failed = loaded === null || (scenario === "Detail error" && !retryKey);
  const pending = scenario === "Detail loading" || (!rows && !loaded);
  const selectionId = useId();
  const card = useRef<HTMLDivElement>(null);
  const follow = useRef(false);
  useEffect(() => {
    if (!follow.current || leaving) return;
    follow.current = false;
    const target =
      card.current?.querySelector<HTMLElement>(
        ".hcare-item>button[aria-expanded=true]",
      ) ??
      card.current?.querySelector<HTMLElement>(".hcare-item>button") ??
      card.current?.querySelector<HTMLElement>(".hcare-all");
    target?.focus({ preventScroll: true });
    if (target && target.getBoundingClientRect().top < 80)
      target.scrollIntoView({
        block: "center",
        behavior: reduced ? "instant" : "smooth",
      });
  }, [selected, leaving, start]);
  const missing = items.findIndex((i) => i.missing || i.partial);
  const duration = reduced ? 0 : 0.32;
  return (
    <div ref={card} className="oc-checks hcare">
      <section
        className="oc-card fg-surface"
        aria-label="Client care"
        aria-busy={loading}
      >
        <header className="oc-head">
          <div>
            <h2 className="hw-card-title">Client care</h2>
            {loading ? (
              <i className="hw-sk" style={{ width: 126 }} />
            ) : (
              counts && (
                <p>
                  <span key={counts} aria-live="polite">
                    {counts}
                  </span>
                  {missing >= 0 && (
                    <button
                      type="button"
                      className="hc-missing"
                      onClick={() =>
                        navigate(() => {
                          follow.current = true;
                          page(Math.floor(missing / 3) * 3);
                          pick(items[missing].id);
                        })
                      }
                    >
                      {items.filter((i) => i.missing || i.partial).length}{" "}
                      missing details
                    </button>
                  )}
                </p>
              )
            )}
          </div>
          {loading ? (
            <i className="hw-sk" style={{ width: 78 }} />
          ) : (
            <Link className="hcare-all" href={destination} prefetch={false}>
              {total > 3 ? "View all " + total : "Open client care"}{" "}
              <ArrowRight size={15} />
            </Link>
          )}
        </header>
        {loading ? (
          <div className="hcare-list" aria-hidden>
            {[1, 2, 3].map((i) => (
              <div className="hcare-item" key={i}>
                <i className="hw-sk hcare-face" />
                <div>
                  <i className="hw-sk" style={{ width: "65%" }} />
                  <i className="hw-sk" style={{ width: "88%" }} />
                  <i className="hw-sk" style={{ width: "50%" }} />
                </div>
              </div>
            ))}
          </div>
        ) : !data ? (
          <div role="status" className="hcare-error">
            Client care couldn’t load.{" "}
            {retry ? (
              <button type="button" onClick={retry}>
                Try again
              </button>
            ) : (
              <RetryCare />
            )}
          </div>
        ) : !total ? (
          <CompactEmpty
            tone={data.total && !paused ? "positive" : "neutral"}
            icon={
              !data.total ? (
                <Users size={22} />
              ) : paused ? (
                <Pause size={22} />
              ) : (
                <CheckCircle weight="fill" size={22} />
              )
            }
            heading={
              !data.total
                ? "No active sales"
                : paused
                  ? "Updates paused"
                  : "You’re up to date"
            }
            text={
              !data.total
                ? "Buyers and sellers will appear here when you add a sale."
                : paused
                  ? "Resume updates in Client care."
                  : data.next
                    ? "Next update due " + data.next + "."
                    : "No updates due today."
            }
          />
        ) : (
          <div className="hcare-list" data-count={shown.length}>
            {shown.map((item, i) => {
              const expanded = selected === item.id;
              return (
                <Fragment key={item.id}>
                  <motion.div
                    layout={reduced ? false : "position"}
                    data-expanded={expanded}
                    data-leaving={leaving === item.id}
                    className="hcare-item"
                    style={{ animationDelay: i * 40 + "ms" }}
                  >
                    {expanded && !reduced && (
                      <motion.span
                        aria-hidden
                        className="hc-selection"
                        layoutId={selectionId}
                        transition={{
                          type: "spring",
                          stiffness: 400,
                          damping: 36,
                          mass: 0.84,
                        }}
                      />
                    )}
                    {expanded &&
                    contact?.people.length &&
                    !failed &&
                    !pending ? (
                      <Suspense fallback={<i className="hw-sk hcare-face" />}>
                        <Faces
                          r={contact}
                          size={36}
                          onEdit={() => editDetails.current?.()}
                        />
                      </Suspense>
                    ) : (
                      <span className="hcare-faces" aria-hidden>
                        {(item.names.length ? item.names : [item.side])
                          .slice(0, 2)
                          .map((name, k) => (
                            <ContactAvatar
                              key={k}
                              art={false}
                              shimmer
                              size={34}
                              contact={{
                                name,
                                roleType:
                                  item.side === "Buyer"
                                    ? "purchaser"
                                    : "vendor",
                              }}
                            />
                          ))}
                      </span>
                    )}
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() =>
                        navigate(() => pick(expanded ? null : item.id))
                      }
                    >
                      <span className="hcare-details">
                        <strong>{item.names.join(" & ") || item.side}</strong>
                        <span>
                          {item.side} at {item.address}
                        </span>
                        <span className="hc-line">
                          <b data-tone={item.urgent ? "red" : "amber"}>
                            {item.status}
                          </b>
                          {(item.signal || item.status !== "First contact") && (
                            <small>{item.signal || item.context}</small>
                          )}
                        </span>
                      </span>
                      {leaving === item.id ? (
                        <CheckCircle weight="fill" size={20} />
                      ) : (
                        <CaretDown size={15} aria-hidden />
                      )}
                    </button>
                  </motion.div>
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        key="details"
                        className="hc-wrap cc-page"
                        inert={!!leaving}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <div
                          className="cc-stage hc-inset"
                          data-appearance="futureglass"
                          data-fg-neutral=""
                        >
                          {failed ? (
                            <div className="hcare-error" role="alert">
                              Couldn’t load this client.{" "}
                              <button onClick={retryDetails}>Try again</button>
                              {!preview && (
                                <Link
                                  href={
                                    path +
                                    "?client=" +
                                    encodeURIComponent(item.id)
                                  }
                                >
                                  Open client care
                                </Link>
                              )}
                            </div>
                          ) : pending ? (
                            <DetailPlaceholder />
                          ) : (
                            <Suspense fallback={<DetailPlaceholder />}>
                              <Workspace
                                hub={{
                                  guard,
                                  save,
                                  compose,
                                  edit: editDetails,
                                  previewIntro,
                                }}
                                book={rows ? undefined : (loaded ?? undefined)}
                                initialRows={
                                  sampleRow ? [sampleRow] : undefined
                                }
                                scenario={
                                  failures ? "Save failure" : "Populated"
                                }
                              />
                            </Suspense>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </Fragment>
              );
            })}
          </div>
        )}
        {total > 3 && (
          <div className="hc-pages">
            <button
              type="button"
              className="hw-icbtn hw-action-circle"
              aria-label="Previous clients"
              disabled={!start}
              onClick={() =>
                navigate(() => {
                  page(start - 3);
                  pick(null);
                })
              }
            >
              <CaretLeft size={15} />
            </button>
            <span aria-live="polite">
              <span key={start}>
                {start + 1}–{Math.min(total, start + 3)} of {total}
              </span>
            </span>
            <button
              type="button"
              className="hw-icbtn hw-action-circle"
              aria-label="Next clients"
              disabled={start + 3 >= total}
              onClick={() =>
                navigate(() => {
                  page(start + 3);
                  pick(null);
                })
              }
            >
              <CaretRight size={15} />
            </button>
          </div>
        )}
      </section>
      {notice && (
        <div className="cc-toast" role="status">
          <CheckCircle weight="fill" size={18} />
          {notice.text}
          {notice.undo && <button onClick={notice.undo}>Undo</button>}
        </div>
      )}
      {drafts.map((row, i) => (
        <Suspense
          key={row.id}
          fallback={<div role="status">Opening email…</div>}
        >
          <Draft
            row={row}
            stackIndex={i}
            save={save}
            fail={failures}
            minimized={active !== row.id}
            minimize={(v) => setActive(v ? null : row.id)}
            close={() =>
              setDrafts((list) => list.filter((item) => item.id !== row.id))
            }
          />
        </Suspense>
      ))}
    </div>
  );
}
function DetailPlaceholder() {
  return (
    <div
      className="hc-loading"
      role="status"
      aria-label="Loading client details"
    >
      <i className="hw-sk hcare-face" />
      <div>
        <i className="hw-sk" />
        <i className="hw-sk" />
      </div>
      <div>
        <i className="hw-sk" />
        <i className="hw-sk" />
      </div>
      <i className="hw-sk" />
    </div>
  );
}
function Draft(props: React.ComponentProps<typeof CareEmail>) {
  const router = useRouter();
  return (
    <CareEmail
      {...props}
      close={() => {
        props.close();
        if (props.row.transactionId) router.refresh();
      }}
    />
  );
}
