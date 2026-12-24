import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { hasAdminPowers } from "@/lib/agent-session";
import { getAgentMilestoneActivity, resolveAgentVisibility, resolveInternalVisibility } from "@/lib/services/agent";
import { confirmationSentence, bellNotificationSentence, resolveConfirmer, BELL_NOTIFICATION_TYPES, pillLabelForType } from "@/lib/updates-copy";
import { readTodoTasks } from "@/lib/services/todo-workspace";
import { taskOwnership } from "@/lib/hub-agenda";
import { taskPerson } from "@/lib/services/task-routing";
import { prisma } from "@/lib/prisma";

// BELL_NOTIFICATION_TYPES + pillLabelForType now live in lib/updates-copy so the
// Updates feed can share the same allowlist and stay a superset of the bell.

// Bell feed = the same "completed step" activity shown on the Updates page
// (/agent/comms), scoped through the canonical visibility resolver so every
// role sees the right files:
//   director / negotiator → their agency's files
//   sales_progressor      → their assigned files
//   admin / superadmin     → all files
//
// Returns the latest items for the dropdown menu + a count of how many are
// newer than the caller's last-read timestamp (the `after` param) for the
// unread badge. Rewritten 2026-08-09: was a bare count keyed on raw agencyId,
// which was wrong for internal staff (agencyId = null).

const MENU_LIMIT = 12;

export async function GET(req: NextRequest) {
  const session = await requireSession();
  const after = req.nextUrl.searchParams.get("after");
  const since = after ? new Date(after) : new Date(0);
  const now = new Date();

  const role = session.user.role;
  const isInternalStaff = role === "admin" || role === "sales_progressor" || role === "viewer";
  const isAdmin = hasAdminPowers(session);
  const vis = isInternalStaff
    ? resolveInternalVisibility(session.user.id, role, isAdmin, session.user.progressionBusinessId, session.user.progressionBusinessRole, session.user.canViewAllFiles)
    : await resolveAgentVisibility(session.user.id, session.user.agencyId);

  const milestones = await getAgentMilestoneActivity(vis, false);

  const milestoneRows = milestones.map((m) => {
    const side = m.milestoneDefinition.side as "vendor" | "purchaser";
    // Scope buyer names to the ACTIVE round so a relisted file never mixes the
    // archived previous buyer with the new one (vendors are file-level; a null
    // round is kept for legacy files).
    const activeRoundId = m.transaction.activeBuyerRoundId ?? null;
    const inRound = (c: { roleType: string; buyerRoundId: string | null }) =>
      c.roleType !== "purchaser" || activeRoundId === null || c.buyerRoundId === null || c.buyerRoundId === activeRoundId;
    const sideContacts = (m.transaction.contacts ?? [])
      .filter((c) => c.roleType === side && inRound(c))
      .map((c) => ({ id: c.id, name: c.name, isPrincipal: c.isPrincipal }));
    const resolved = resolveConfirmer(m, sideContacts);
    // No provenance at all = a twin close (the mirrored half of a paired
    // step): confirmer stays null and the sentence renders as a plain fact.
    const confirmer = resolved.confirmer
      ?? (m.completedBy ? ({ kind: "agent", name: m.completedBy.name ?? "A colleague" } as const) : null);
    const principals = resolved.principals;
    // For a portal/helper-confirmed step, show whoever confirmed (audit #16
    // phase 2): the exact contact if recorded, else the side's contact.
    const confirmingContact =
      confirmer?.kind === "client" || confirmer?.kind === "helper"
        ? (m.transaction.contacts ?? []).find((c) => c.id === m.confirmedByContactId)
          ?? (m.transaction.contacts ?? []).find((c) => c.roleType === side && inRound(c))
        : null;
    // A staff confirmation the viewer made themselves still shows in the
    // dropdown, but shouldn't drive the red unread badge — otherwise every
    // confirm you make re-alerts you about your own action. Client/helper
    // (portal) confirmations are someone else's and always count.
    const mine =
      m.completedById === session.user.id &&
      confirmer?.kind !== "client" &&
      confirmer?.kind !== "helper";
    // Date-milestones (PM6 valuation / PM9 survey "booked") store the future
    // EVENT date in completedAt; the real confirmation time is createdAt. When
    // completedAt is in the future, date the feed by createdAt instead — otherwise
    // a future date sits permanently newer than any "read" marker, so the unread
    // badge can never clear (and the item wrongly reads "Just now").
    const completedAt = m.completedAt ? new Date(m.completedAt) : null;
    const occurredAt = completedAt && completedAt <= now ? completedAt : (m.createdAt ?? completedAt ?? new Date(0));
    return {
      at: occurredAt,
      countable: !mine,
      item: {
        id: m.id,
        txId: m.transaction.id,
        address: m.transaction.propertyAddress,
        sentence: confirmationSentence({ code: m.milestoneDefinition.code, side, confirmer, sideContacts: principals, milestoneName: m.milestoneDefinition.name, isDesktopValuation: m.milestoneDefinition.code === "PM6" && !m.eventDate }),
        who: confirmer?.kind ?? "agent",
        // The confirming side, so the bell can tint the branded fallback avatar
        // (seller blue / buyer green) when the client has no photo.
        side,
        avatarImage: confirmer?.kind === "agent" ? (m.completedBy?.image ?? null)
          : confirmer?.kind === "client" || confirmer?.kind === "helper" ? (confirmingContact?.image ?? null)
          : null,
        // Solicitor confirms carry the firm name so the id-card avatar reads
        // "Pictons" rather than a nameless badge (critique 2026-09-30).
        avatarName: confirmer?.kind === "agent" ? (m.completedBy?.name ?? "")
          : confirmer?.kind === "client" || confirmer?.kind === "helper" ? (confirmingContact?.name ?? "")
          : confirmer?.kind === "solicitor" ? (m.confirmedBySolicitorFirm?.name ?? "")
          : "",
        at: occurredAt.toISOString(),
        updateLabel: null as string | null,
      },
    };
  });

  // Allowlisted non-confirmation notifications for this user (e.g. a client
  // added their chain agent). Scoped to session.user.id — no cross-tenant leak.
  const notifications = await prisma.notification.findMany({
    where: { userId: session.user.id, type: { in: [...BELL_NOTIFICATION_TYPES,"task_assigned","task_completed","task_nudge","task_progress","task_reopened","task_cleared"] } },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { transaction: { select: { propertyAddress: true } } },
  });
  // Store only opaque references. Resolve the task within today's access scope
  // so an old alert cannot reveal a file after reassignment or loss of access.
  const taskNotices=notifications.filter(n=>n.type.startsWith("task_"));
  const visible=taskNotices.length?await readTodoTasks(session,true,false):[];
  const actors=taskNotices.length?await prisma.user.findMany({
    where:{id:{in:taskNotices.map(n=>String((n.payload as {actorId?:string})?.actorId??""))}},
    select:{id:true,name:true,image:true,role:true}
  }):[];
  const seen=new Set<string>();
  const notifRows = notifications.map((n) => {
    const payload = (n.payload ?? {}) as Record<string, unknown>;
    const task=n.type.startsWith("task_")?visible.find(t=>t.id===payload.taskId):undefined;
    const actor=task?actors.find(a=>a.id===payload.actorId):undefined;
    const completed=n.type==="task_completed";
    const incoming=n.type==="task_nudge" || n.type==="task_assigned";
    const verb=n.type==="task_nudge"?" nudged you about ":completed?" completed ":n.type==="task_reopened"?" reopened ":
      n.type==="task_progress"?" shared an update on ":n.type==="task_cleared"?" cleared the update on ":" assigned you ";
    const label=n.type==="task_nudge"?"Nudge":completed?"Completed":n.type==="task_reopened"?"Reopened":incoming?"Assigned":"Update";
    if(n.type.startsWith("task_")){
      if(!task || !actor || seen.has(task.id) || task.routingIssue)return null;
      if(incoming){
        if(taskOwnership(task,session.user.id)!=="mine" || task.status==="done" || actor.id!==task.createdBy.id)return null;
      }else if(task.createdBy.id!==session.user.id || completed!==(task.status==="done") ||
        (!completed && actor.id!==task.assignedTo?.id))return null;
      seen.add(task.id);
    }
    return {
      at: n.createdAt,
      countable: true,
      item: {
        id: n.id,
        txId: n.transactionId ?? "",
        address: n.transaction?.propertyAddress ?? "To-do",
        taskId:task?.id,
        taskRole:actor?.role,
        sentence: task && actor ? actor.name+verb+"“"+task.title+"”" : bellNotificationSentence(n.type, payload),
        who: "client" as const,
        // Non-milestone notifications are genuinely side-agnostic (chain agent
        // added, chase note, etc.) — no side to tint by, so the neutral person.
        side: null as "vendor" | "purchaser" | null,
        avatarImage: actor?taskPerson(actor).image:null,
        avatarName: actor?.name??"",
        at: n.createdAt.toISOString(),
        // Informational "for your awareness" item — a quiet pill tells it from
        // confirmations ("Paused" for a chase pause, "Update" otherwise).
        updateLabel: task?label:pillLabelForType(n.type),
      },
    };
  }).filter(row=>row!==null);

  // Merge both sources, newest first.
  const all = [...milestoneRows, ...notifRows].sort((a, b) => b.at.getTime() - a.at.getTime());
  const items = all.slice(0, MENU_LIMIT).map((r) => r.item);
  // Unread = everything newer than the last-read stamp (across the full set,
  // not just the menu slice, so the badge is accurate even past 12), EXCLUDING
  // the viewer's own staff confirmations — those still appear in the list but
  // don't re-alert you about an action you just took.
  const count = all.filter((r) => r.countable && r.at > since).length;

  return NextResponse.json({ count, items });
}
