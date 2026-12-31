"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { manageBooking } from "@/app/actions/appointment-client";
import type { ClientView, ClientResult } from "@/lib/services/appointments/client";
import type { Slot } from "./Appointment";
import {
  BookingHost,
  BookingNotice,
  BookingLayout,
  AvailableTimes,
  BookingReview,
  BookingResult,
} from "./ClientBooking";
import {
  ClientAppointment,
  OtherAppointment,
  ManageAppointment,
  appointmentAccent,
  type ClientPanel,
} from "./ClientPortal";
type Stage = "pick" | "review" | "confirmed" | "moved" | "cancel" | "cancelled" | "portal";

export function BookingJourney({ initial, portal }: { initial?: ClientView; portal?: string }) {
  const [v, set] = useState(initial);
  const [stage, go] = useState<Stage>(portal ? "portal" : "pick");
  const [issue, notice] = useState<ClientResult["issue"]>();
  const [day, date] = useState(initial?.days[0]?.date ?? "");
  const [slot, pick] = useState<Slot>();
  const [panel, show] = useState<ClientPanel | null>(null);
  const [note, write] = useState(initial?.question ?? "");
  const [saving, wait] = useState(false);
  const first = useRef(true),
    working = useRef(false);
  // PortalAutoRefresh already reloads the page data on return. React keeps
  // this component mounted, so adopt the new snapshot when back at the card.
  // Keep edits on their original revision until saved or abandoned.
  const lastPortal = useRef(initial);
  useEffect(() => {
    if (!portal || !initial || initial === lastPortal.current || saving || working.current) return;
    if (stage !== "portal" && stage !== "cancelled") return;
    lastPortal.current = initial;
    if (stage === "cancelled" && initial.revision === v?.revision) return;
    if (initial.revision !== v?.revision) show(null);
    set(initial);
    date(initial.days[0]?.date ?? "");
    write(initial.question);
    notice(undefined);
    go("portal");
  }, [portal, initial, saving, stage, v?.revision]);

  // The email-link management screen lives outside the portal layout.
  // Refresh idle views on return, never while typing or confirming a change.
  useEffect(() => {
    if (portal || !v || saving || issue || panel || slot || note !== v.question ||
        !["confirmed", "moved", "portal", "pick"].includes(stage)) return;
    const { reference, revision } = v;
    let disposed = false;
    let timer: number | undefined;
    function onReturn() {
      window.clearTimeout(timer);
      if (document.visibilityState !== "visible") return;
      timer = window.setTimeout(async () => {
        if (working.current) return;
        try {
          const result = await manageBooking({ action: "read", forAppointment: reference });
          if (disposed || working.current) return;
          if (result.issue === "withdrawn" || result.issue === "invalid" || result.issue === "expired") {
            notice(result.issue);
            return;
          }
          const fresh = result.view;
          if (!fresh || fresh.reference !== reference) return;
          set(fresh);
          date((d) => fresh.days.some((x) => x.date === d) ? d : fresh.days[0]?.date ?? "");
          if (fresh.revision !== revision) {
            write(fresh.question);
            go(fresh.slot ? (stage === "portal" ? "portal" : "confirmed") : "pick");
          }
        } catch {
          // Preserve the last view after a transient failure. Actions still
          // verify the grant and revision before returning a link or writing.
        }
      }, 150);
    }
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [portal, v, stage, saving, issue, panel, slot, note]);

  const run = useCallback(
    async (action: string, fragment?: string) => {
      if (working.current) return;
      working.current = true;
      wait(true);
      try {
        const payload =
          action === "read" || action === "refresh"
            ? { action }
            : {
                action,
                revision: v?.revision,
                ...(action === "book" || action === "move" ? { start: slot?.id, question: note } : {}),
              };
        let result = await manageBooking(payload, fragment, portal);
        if (result.join) {
          window.location.assign(result.join);
          return;
        }
        if (result.issue === "cancelled") {
          show(null);
          notice(undefined);
          go("cancelled");
          return;
        }
        const conflict = result.issue === "busy";
        if (conflict) result = await manageBooking({ action: "read" }, undefined, portal);
        notice(conflict && result.view ? "busy" : result.issue);
        const fresh = result.view;
        if (!fresh) return;
        set(fresh);
        if (portal) lastPortal.current = initial;
        show(null);
        pick(undefined);
        date(fresh.days[0]?.date ?? "");
        if (!conflict) write(fresh.question);
        go(
          conflict
            ? "pick"
            : !fresh.slot
              ? "pick"
              : portal
                ? "portal"
                : action === "move"
                  ? "moved"
                  : "confirmed",
        );
      } catch {
        notice("offline");
      } finally {
        wait(false);
        working.current = false;
      }
    },
    [v?.revision, slot?.id, note, portal, initial],
  );
  useEffect(() => {
    if (!first.current || portal) return;
    first.current = false;
    const token = location.hash.slice(1);
    if (!token) {
      void run("read");
      return;
    }
    const path = location.pathname;
    // Strip the code immediately. On a cold visit this child effect can run
    // before the App Router installs its History API listener.
    history.replaceState(history.state, "", path);
    queueMicrotask(() => {
      if (location.pathname !== path) return;
      // Commit the clean path through the now-mounted router *before* the
      // cookie-setting action. Otherwise a later render can restore the hash.
      history.replaceState(null, "", path);
      void run("read", token);
    });
  }, [portal, run]);
  // A server action that sets the booking cookie can restore the initial URL
  // when the router commits. Clear it again after that commit, without a new read.
  useEffect(() => {
    if (!portal && !saving && location.hash && location.pathname === "/portal/appointments") {
      history.replaceState(null, "", location.pathname);
    }
  }, [portal, saving, v, issue]);
  function start() {
    show(null);
    pick(undefined);
    go("pick");
  }
  function keep() {
    write(v?.question ?? "");
    notice(undefined);
    go(portal ? "portal" : "confirmed");
  }
  if (issue === "invalid" || issue === "withdrawn" || issue === "expired" || issue === "requested")
    return (
      <BookingLayout recovery>
        <BookingNotice issue={issue} onAction={() => void run("refresh")} />
      </BookingLayout>
    );
  if (!v)
    return issue ? (
      <BookingLayout recovery>
        <BookingNotice issue="invalid" onAction={() => void run("read")} />
      </BookingLayout>
    ) : null;
  const { host, side, slot: current, accent } = v;
  if (stage === "portal" && !issue)
    return (
      <div {...appointmentAccent(accent)}>
        <ClientAppointment
          {...(current
            ? { status: "booked" as const, slot: current }
            : { status: "invited" as const, slot: null })}
          host={host}
          onBook={start}
          onManage={() => show("manage")}
          onJoin={() => show("join")}
        />
        {current && (
          <ManageAppointment
            host={host}
            slot={current}
            note={v.question}
            panel={panel}
            accent={accent}
            onClose={() => show(null)}
            onCancel={() => show("cancel")}
            onRelease={() => run("cancel")}
            onMove={start}
            onJoin={() => run("join")}
          />
        )}
        {v.other && <OtherAppointment {...v.other} />}
      </div>
    );
  const selected = v.days.find((d) => d.date === day);
  const unavailable = !v.days.length || !selected;
  const review = (stage === "review" || issue === "pending") && slot;
  return (
    <div {...appointmentAccent(accent)} inert={saving} aria-busy={saving}>
      <BookingLayout
        recovery={false}
        property={<BookingHost host={host} address={v.address} locality="" photo="" side={side} />}
      >
        {review ? (
          <BookingReview
            host={host}
            slot={review}
            current={current ?? undefined}
            note={note}
            onNote={write}
            onBack={start}
            onConfirm={() => run(current ? "move" : "book")}
            onKeep={keep}
            pending={issue === "pending" || saving}
            onCheck={() => run("read")}
          />
        ) : issue === "contact" || issue === "offline" || (stage === "pick" && unavailable) ? (
          <BookingNotice
            issue={issue === "contact" ? "contact" : issue === "offline" ? "offline" : "unavailable"}
            host={host}
            onAction={() => run(issue === "offline" ? "read" : "callback")}
          />
        ) : stage === "pick" || !current ? (
          <AvailableTimes
            host={host}
            days={v.days}
            selected={slot}
            date={day}
            client={v.name}
            side={side}
            current={current ?? undefined}
            conflict={issue === "busy"}
            onSelect={pick}
            onDay={(d) => {
              date(d);
              pick(undefined);
            }}
            onNext={() => {
              notice(undefined);
              go("review");
            }}
            onKeep={keep}
          />
        ) : (
          <BookingResult
            slot={current}
            stage={stage === "portal" || stage === "review" ? "confirmed" : stage}
            host={host}
            email={v.email}
            note={note}
            onManage={() => go("portal")}
            onMove={start}
            onCancel={() => go("cancel")}
            onKeep={keep}
            onRelease={() => run("cancel")}
            onAgain={() => run("again")}
          />
        )}
      </BookingLayout>
    </div>
  );
}
