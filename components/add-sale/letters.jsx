import { useState } from "react";
import { EnvelopeSimple, CaretDown, Clock, Eye, PaperPlaneTilt, Plus } from "@phosphor-icons/react";
import { ContactAvatar } from "@/components/ui/Avatar";
import { Portrait, ico, Toggle, Fold } from "./preview";
import { peopleOf } from "./file-model";
import { letters, jobs, short, addressKey } from "./post";
import { Letter } from "./studio";
export { letters, jobs, short, Letter };
export const groupNames = (d, s) =>
  peopleOf(d, s)
    .map((k) => d[k])
    .filter(Boolean)
    .join(" & ");
export function Outbox({ c }) {
  const { d, patch, mail, out } = c;
  const { sender, top, scheduled, now, later, pro, paused } = letters(c);
  const sections = c.book.m.sections ?? (c.book.m.sections = {});
  const [open, S] = useState(sections.mail || ""),
    [item, L] = useState(()=>{
      const demo = c.config.canonical && c.book.loading?.example?.letter;
      if (!demo) return null;
      const item=top.find(p=>p.kind===demo.kind) || scheduled.find(p=>p.kind===demo.kind);
      return item ? {...item.people?.[0],...item,example:demo} : null;
    });
  const recipient = item && top.find(p=>p.kind === item.kind && (item.k ? p.k === item.k : item.id && p.id === item.id));
  const on = scheduled.filter((n) => n.enabled);
  const expand = (k) => {
    sections.mail = k === open ? "" : k;
    S(sections.mail);
  };
  const select = (p, v) => {
    if (p.k) patch({ [p.k + "Invite"]: v });
    else patch({ links: d.links.map((n) => (n.uid === p.id ? { ...n, invite: v } : n)) });
  };
  const line = (p) => (
    <div className="p4-addressee" key={p.type + (p.k || p.id)}>
      <button
        type="button"
        className="p4-row"
        aria-label={p.email ? "Preview " + p.type + " for " + p.who : "Add email for " + p.who}
        onClick={() => L(p)}
      >
        {p.k ? (
          <Portrait d={d} k={p.k} size={34} />
        ) : (
          <ContactAvatar contact={{ name: p.who, roleType: "agent" }} size={34} identityRole="agent" />
        )}
        <span>
          <b>{p.who}</b>
          <small>
            {p.side}
            {p.kind === "portal"
              ? " · Portal"
              : p.kind === "chain"
                ? " · Chain"
                : p.link
                  ? " · Portal included"
                  : " · Introduction"}
            {mail.copies?.[addressKey(p)] && !p.fixed ? " · Edited" : ""}
          </small>
          <small>{p.email || "Add email address"}</small>
          {p.reason && p.email && <small>{p.reason}</small>}
        </span>
        {ico(p.email ? Eye : Plus, 18)}
      </button>
      {!p.fixed && !p.reason && (
        <Toggle title={p.type + " for " + p.who} value={p.selected} on={(v) => select(p, v)} />
      )}
    </div>
  );
  const section = (key, Icon, title, summary2, body) => (
    <div className="p4-post-section" data-open={open === key}>
      <button className="p4-row" aria-expanded={open === key} onClick={() => expand(key)}>
        {ico(Icon, 21)}
        <span>
          <b>{title}</b>
          <small>{summary2}</small>
        </span>
        {ico(CaretDown, 17)}
      </button>
      <Fold open={open === key}>
        <div className="p4-letter-list">{body}</div>
      </Fold>
    </div>
  );
  const build = (p) =>
    p.kind === "intro" ? "Introduction" : p.kind === "portal" ? "Portal invitation" : "Chain invitation";
  const names =
    now
      .slice(0, 2)
      .map((a) => short(a.who))
      .join(" & ") + (now.length > 2 ? " + " + (now.length - 2) : "");
  const disabled = top.filter((n) => !!n.reason),
    options = top.filter((n) => !n.fixed && !n.reason);
  const eligibles = on.filter((x) => x.people.length);
  const summary = paused
    ? "On hold · No emails"
    : now.length
      ? (now.length === 1 ? build(now[0]) : now.length + " emails") + " · " + names
      : "No emails selected";
  return (
    <div className="p4-outbox">
      <div className="p4-title">
        <h2>Who will hear from you?</h2>
      </div>
      <div className="p4-panel">
        {section(
          "now",
          PaperPlaneTilt,
          "On creation",
          summary,
          <>
            {paused ? (
              <p>Introductions and invitations are paused until the progressor can take the sale on.</p>
            ) : (
              <>
                {pro && now.some((n) => n.fixed) && (
                  <p>
                    {mail.portal === false
                      ? "Introductions won’t include a portal link."
                      : "The introduction includes a private portal link. Each person gets one email."}
                  </p>
                )}
                {pro && !now.some((n) => n.fixed) && (
                  <p>
                    {c.out ? "Your progressor’s settings" : "Your business settings"} determine who gets an
                    introduction. None are due.
                  </p>
                )}
                {!!options.length && <p>Choose who to invite. Tap a name to see their email.</p>}
                {!top.length && <p>Add contacts to your file to invite them.</p>}
                {top.filter((n) => !n.reason).map(line)}
                {!options.length && !now.length && !!disabled.length && <p>See “Not sending” for details.</p>}
              </>
            )}
          </>,
        )}
        {section(
          "next",
          Clock,
          "Managed automatically",
          paused
            ? "Paused"
            : on.length
              ? (out ? "Progressor’s settings" : on.length + " of 5 enabled") +
                " · " +
                (eligibles.length ? "Only when due" : "Waiting for contacts")
              : "Off · Reminders still appear",
          <>
            <p>
              {paused
                ? "No automatic emails while the file is on hold."
                : out
                  ? "Your progressor controls the schedule."
                  : "Your team’s schedule applies. Open a name to see an example."}
            </p>
            {scheduled.map((p) => (
              <div className="p4-job" key={p.type}>
                <b>{p.type}</b>
                {!p.enabled ? (
                  <small>{paused ? "Paused" : "Off"}</small>
                ) : (
                  <>
                    <small>{p.when}</small>
                    {p.people.length ? (
                      p.people.map((a, j) => (
                        <button key={j} onClick={() => L({ ...a, ...p })}>
                          {a.who}
                          {ico(Eye, 16)}
                        </button>
                      ))
                    ) : (
                      <small>
                        {p.type === "Chain updates"
                          ? "No invited neighbouring agents yet"
                          : "No eligible email addresses yet"}
                      </small>
                    )}
                  </>
                )}
              </div>
            ))}
          </>,
        )}
        {section(
          "hold",
          EnvelopeSimple,
          "Not sending",
          later.length
            ? (later.some((p) => p.reason === "No email address") ? "Missing email · " : "") +
                later.length +
                (later.length === 1 ? " recipient" : " recipients")
            : now.length
              ? "Everyone eligible is included"
              : "No recipients yet",
          <>
            {later.length ? (
              <>{later.map(line)}</>
            ) : (
              <p>
                {top.length
                  ? "You can change invitations under “On creation”."
                  : "No contacts have been added yet."}
              </p>
            )}
          </>,
        )}
      </div>
      {item && <Letter c={c} item={recipient ? {...item,...recipient} : item} close={() => L(null)} />}
    </div>
  );
}
