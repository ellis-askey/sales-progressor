import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
  getDailyOps,
  type DailyOps,
  type SectionError,
  type DayInfo,
  type CallsInfo,
  type OutreachInfo,
  type CorrespondenceInfo,
  type SupportInfo,
  type HealthInfo,
} from "@/lib/command/daily-ops";
import InfoTip from "@/components/command/shared/InfoTip";
import { getCustomersNeedingAttention } from "@/lib/command/customer-health";

// Daily Operations — the thin "Today" band on the Command Centre overview
// (Business OS Batch 6D, doc 09 §9). Composes existing authoritative records
// only; every card links to the workspace that owns its number. Reuses the
// overview page's card system (bg-neutral-900 / border-neutral-800 / rounded-xl,
// text-xs neutral-400 headers) rather than inventing a new style (Law 14).

function isErr<T extends { error?: false }>(s: T | SectionError): s is SectionError {
  return (s as SectionError).error === true;
}

const CARD = "bg-neutral-900 border border-neutral-800 rounded-xl";
const CARD_LINK = `${CARD} block px-4 py-3.5 hover:bg-neutral-800/40 hover:border-neutral-700 transition-colors group`;

function CardError({ label }: { label: string }) {
  return (
    <div className={`${CARD} px-4 py-3.5`}>
      <p className="text-xs text-neutral-400 mb-1">{label}</p>
      <p className="text-sm text-neutral-500">Couldn&rsquo;t load right now.</p>
    </div>
  );
}

function CardLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs text-neutral-400 mb-1">
      {children}
      <span className="text-neutral-600 group-hover:text-neutral-400 transition-colors"> ›</span>
    </p>
  );
}

const NON_WORKING_LABEL: Record<NonNullable<DayInfo["nonWorkingReason"]>, string> = {
  weekend: "weekend",
  bank_holiday: "bank holiday",
  closure: "office closed",
};

function CallsCard({ calls, day }: { calls: CallsInfo; day: DayInfo | SectionError }) {
  const workingDay = !isErr(day) && day.isWorkingDay;
  const reason = !isErr(day) && day.nonWorkingReason ? NON_WORKING_LABEL[day.nonWorkingReason] : null;
  const pct = Math.min(100, Math.round((calls.logged / calls.target) * 100));
  const met = calls.logged >= calls.target;
  return (
    <Link href={calls.link} className={CARD_LINK}>
      <CardLabel>Calls</CardLabel>
      {workingDay || isErr(day) ? (
        <>
          <p className="text-2xl font-bold text-white tabular-nums">
            {calls.logged}
            <span className="text-sm font-semibold text-neutral-500">/{calls.target}</span>
          </p>
          <div className="mt-2 h-1.5 rounded-full bg-neutral-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${met ? "bg-emerald-400" : "bg-blue-400"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5 tabular-nums">
            {calls.conversations} conversation{calls.conversations === 1 ? "" : "s"}
          </p>
        </>
      ) : (
        // Non-working days NEVER show a failure state for calls.
        <>
          <p className="text-sm font-medium text-neutral-400 mt-1">Not a working day</p>
          <p className="text-[11px] text-neutral-600 mt-1">
            {reason}
            {calls.logged > 0 ? ` · ${calls.logged} logged anyway` : ""}
          </p>
        </>
      )}
    </Link>
  );
}

function OutreachCard({ o }: { o: OutreachInfo }) {
  return (
    <Link href={o.link} className={CARD_LINK}>
      <CardLabel>Outreach</CardLabel>
      {o.state === "campaigns_off" ? (
        <>
          <p className="text-sm font-medium text-neutral-400 mt-1">Campaigns off</p>
          <p className="text-[11px] text-neutral-600 mt-1">dispatch kill-switch is off</p>
        </>
      ) : o.state === "nothing_due" ? (
        <>
          <p className="text-sm font-medium text-neutral-300 mt-1">Nothing due</p>
          <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
            up to {o.allowanceToday} allowed today
          </p>
        </>
      ) : (
        <>
          <p className="text-2xl font-bold text-white tabular-nums">
            {o.confirmedToday}
            <span className="text-sm font-semibold text-neutral-500"> confirmed</span>
          </p>
          <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
            up to {o.allowanceToday} allowed · {o.acceptedToday} provider-accepted
            {o.dueSteps > 0 ? ` · ${o.dueSteps} due` : ""}
          </p>
        </>
      )}
      {!o.mailboxConfigured && o.state !== "campaigns_off" && (
        <p className="text-[11px] text-neutral-600 mt-1">mailbox not configured</p>
      )}
    </Link>
  );
}

function CorrespondenceCard({ c }: { c: CorrespondenceInfo }) {
  return (
    <div className={`${CARD} overflow-hidden`}>
      <Link
        href={c.inboxLink}
        className="block px-4 pt-3.5 pb-2 hover:bg-neutral-800/40 transition-colors group"
      >
        <CardLabel>Correspondence</CardLabel>
        <p className="text-2xl font-bold text-white tabular-nums">
          {c.outstandingReplies}
          <span className="text-sm font-semibold text-neutral-500">
            {" "}
            {c.respondedAtSupported
              ? `repl${c.outstandingReplies === 1 ? "y" : "ies"} awaiting response`
              : `repl${c.outstandingReplies === 1 ? "y" : "ies"} received`}
          </span>
        </p>
      </Link>
      <Link
        href={c.prospectsLink}
        className="block px-4 pb-3 pt-1 hover:bg-neutral-800/40 transition-colors group"
      >
        <p className="text-[11px] text-neutral-500 tabular-nums">
          {c.interestedProspects} interested · {c.followUpsDue} follow-up
          {c.followUpsDue === 1 ? "" : "s"} due
          <span className="text-neutral-600 group-hover:text-neutral-400 transition-colors"> ›</span>
        </p>
      </Link>
    </div>
  );
}

function SupportCard({ s }: { s: SupportInfo }) {
  return (
    <Link href={s.link} className={CARD_LINK}>
      <CardLabel>Support</CardLabel>
      <p className={`text-2xl font-bold tabular-nums ${s.waitingOnUs > 0 ? "text-amber-400" : "text-white"}`}>
        {s.waitingOnUs}
        <span className="text-sm font-semibold text-neutral-500"> waiting on us</span>
      </p>
      <p className="text-[11px] text-neutral-500 mt-1 tabular-nums">
        {s.unread} unread message{s.unread === 1 ? "" : "s"}
      </p>
    </Link>
  );
}

function HealthCard({ h }: { h: HealthInfo }) {
  const allClear = h.critical === 0 && h.failedJobs === 0;
  return (
    <Link href={h.link} className={CARD_LINK}>
      <CardLabel>Health</CardLabel>
      {allClear ? (
        <p className="text-sm font-medium text-emerald-400 mt-1">No critical problems</p>
      ) : (
        <p className="text-2xl font-bold tabular-nums text-white">
          {h.critical > 0 && <span className="text-red-400">{h.critical} critical</span>}
          {h.critical > 0 && h.failedJobs > 0 && <span className="text-neutral-600"> · </span>}
          {h.failedJobs > 0 && (
            <span className="text-amber-400 text-base font-semibold">
              {h.failedJobs} job{h.failedJobs === 1 ? "" : "s"}
            </span>
          )}
        </p>
      )}
      {h.notConfiguredSources.length > 0 && (
        <p className="text-[11px] text-neutral-600 mt-1">
          {h.notConfiguredSources.join(", ")} not configured
        </p>
      )}
    </Link>
  );
}

// Batch 8C — the minimal "customers needing attention" hook: ONE small card
// counting the bounded strong-signal list (billing failed, repeated bugs,
// inactive with live sales). The full accountability framework is explicitly
// deferred; this is a count + a link, nothing more. Degrades to null (card
// hidden is dishonest — a load failure renders the error card instead).
function CustomersCard({ n }: { n: number }) {
  return (
    <Link href="/command/agencies" className={CARD_LINK}>
      <CardLabel>Customers</CardLabel>
      <p className={`text-2xl font-bold tabular-nums ${n > 0 ? "text-amber-400" : "text-white"}`}>
        {n}
        <span className="text-sm font-semibold text-neutral-500"> needing attention</span>
      </p>
      <p className="text-[11px] text-neutral-500 mt-1">billing, repeated bugs, gone quiet</p>
    </Link>
  );
}

export async function DailyOpsPanel() {
  const session = await getServerSession(authOptions);
  const ops: DailyOps = await getDailyOps(session?.user?.id ?? "unknown");
  // Same per-section degradation discipline as getDailyOps: a failure here can
  // never blank the band.
  let customersNeedingAttention: number | null = null;
  try {
    customersNeedingAttention = (await getCustomersNeedingAttention()).length;
  } catch {
    customersNeedingAttention = null;
  }

  const day = ops.day;
  return (
    <section>
      <h2 className="text-xs font-semibold text-neutral-400 mb-4 flex items-center gap-1.5 flex-wrap">
        Daily operations
        {!isErr(day) && (
          <span className="text-neutral-500 font-normal">
            · {day.dateLabel}
            {!day.isWorkingDay && day.nonWorkingReason && (
              <span className="text-neutral-600"> · {NON_WORKING_LABEL[day.nonWorkingReason]}</span>
            )}
          </span>
        )}
        <InfoTip label="What this band shows">
          Your morning view: calls logged against the 20-a-day bar, what the
          outreach engine did (mailbox-confirmed sends against today&rsquo;s
          warm-up allowance), replies and follow-ups waiting, support waiting on
          us, and anything operationally critical. Each card opens its workspace.
        </InfoTip>
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {isErr(ops.calls) ? <CardError label="Calls" /> : <CallsCard calls={ops.calls} day={day} />}
        {isErr(ops.outreach) ? <CardError label="Outreach" /> : <OutreachCard o={ops.outreach} />}
        {isErr(ops.correspondence) ? (
          <CardError label="Correspondence" />
        ) : (
          <CorrespondenceCard c={ops.correspondence} />
        )}
        {isErr(ops.support) ? <CardError label="Support" /> : <SupportCard s={ops.support} />}
        {isErr(ops.health) ? <CardError label="Health" /> : <HealthCard h={ops.health} />}
        {customersNeedingAttention == null ? (
          <CardError label="Customers" />
        ) : (
          <CustomersCard n={customersNeedingAttention} />
        )}
      </div>
    </section>
  );
}
