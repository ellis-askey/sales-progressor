import "server-only";
import { hashPayload } from "@/lib/mcp/actions/approval";
import { FileRefusal } from "@/lib/mcp/actions/reviewed-file";
import { scopeFromIdentity } from "@/lib/mcp/oauth/identity";
import { prisma } from "@/lib/prisma";
import { canReadTransaction } from "@/lib/security/access-scope";
import { canAgentAccessFile } from "@/lib/security/agent-file-access";
import { getMcpDeliveryMode } from "./mcp-controls";
import { extractMentions } from "./activity-mentions";
import { notifyNoteReply, notifyNoteMention } from "./notifications";
import type { currentSale, SaleDb } from "./mcp-reviewed-sale";

type FileContext = Awaited<ReturnType<typeof currentSale>>;
type Audience = { businessOnly: boolean; authorId: string | null };
type Person = { id: string; name: string; personRef: string; role: string };
type Recipient = { kind: "reply" | "mention"; person: Person };
const present = ({ name, role, personRef }: Person) => ({ name, role, personRef });
const invalid = () => new FileRefusal("Check the names and file access in this thread before requesting an alert.");

// The Activity panel suggests colleagues from the viewer's agency and the
// assigned progressor. The separate author choice targets the root author,
// never the author of an intermediate reply. Apply live file access to both.
async function people(db: SaleDb, { sale, who }: FileContext, audience: Audience) {
  const agency = !audience.businessOnly && !!who.agencyId && who.agencyId === sale.agencyId;
  const direct = [sale.assignedUserId, audience.authorId].filter((v): v is string => !!v);
  const candidates = await db.user.findMany({
    where: { id: { not: who.id }, isDemo: false, deactivatedAt: null,
      role: { in: ["director", "negotiator", "sales_progressor"] },
      OR: [{ id: { in: direct } }, ...(agency ? [{ agencyId: sale.agencyId }] : [])] },
    select: { id: true, name: true, role: true, email: true, agencyId: true, progressionBusinessId: true,
      progressionBusinessRole: true, canViewAllFiles: true, sessionVersion: true, deactivatedAt: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const team: Person[] = [];
  let author: Person | null = null;
  for (const user of candidates) {
    if (!user.name?.trim() || (audience.businessOnly &&
        (!sale.progressionBusinessId || user.progressionBusinessId !== sale.progressionBusinessId || user.agencyId))) continue;
    let scope;
    try { scope = scopeFromIdentity(user); } catch { continue; }
    const eligible = canReadTransaction(scope, sale);
    if (!eligible || !await canAgentAccessFile({ user }, sale)) continue;
    const person = { id: user.id, name: user.name, role: user.role, personRef: hashPayload([sale.id, user.id]) };
    if (user.id === audience.authorId) author = person;
    if (user.id === sale.assignedUserId || (agency && user.agencyId === sale.agencyId)) team.push(person);
  }
  return { author, team };
}

export async function activityAlertOptions(db: SaleDb, file: FileContext, audience: Audience) {
  const { author, team } = await people(db, file, audience);
  return { author: author ? present(author) : null, mentionable: team.map(present) };
}

async function live() {
  return (await getMcpDeliveryMode().catch(() => "intercept")) === "live";
}

export async function planActivityAlerts(db: SaleDb, file: FileContext, audience: Audience,
  input: { content: string; notifyAuthorRef?: string; mentionRefs?: string[] }) {
  const { sale, who } = file;
  const requested = input.mentionRefs ?? [];
  const recipients: Recipient[] = [];
  if (input.notifyAuthorRef || requested.length || /(^|\s)@/.test(input.content)) {
    const { team, author } = await people(db, file, audience);
    const matched = extractMentions(input.content, team);
    const mentions = team.filter(p => matched.includes(p.id));
    if (input.notifyAuthorRef) {
      if (!author || author.personRef !== input.notifyAuthorRef || matched.includes(author.id)) throw invalid();
      recipients.push({ kind: "reply", person: author });
    }
    if (requested.length !== mentions.length || mentions.some(p => !requested.includes(p.personRef)) ||
        new Set(mentions.map(p => p.name)).size !== mentions.length) throw invalid();
    for (const person of mentions) recipients.push({ kind: "mention", person });
  }
  const devices = recipients.length > 0 && await live();
  const actor = who.name || "A colleague";
  const state = { recipients, devices, actor };
  const rows = recipients.map(({ kind, person }) => ({
    label: kind === "reply" ? "Tell the original author" : "Mention", value: person.name + " (" + person.role + ")",
  }));
  if (recipients.length) rows.push({ label: "Alerts", value: devices
    ? "TSP bell and a device alert if subscribed. No email."
    : "TSP bell only. Device alerts are held. No email." });
  return {
    state, rows,
    record: async () => {
      for (const { kind, person } of recipients) {
        // The bell renders the actor and property. Keep private discussion
        // text on the file rather than copying it into an alert payload.
        const common = { userId: person.id, transactionId: sale.id, propertyAddress: sale.propertyAddress, notePreview: "" };
        if (kind === "reply") await notifyNoteReply({ ...common, replierName: actor }, db);
        else await notifyNoteMention({ ...common, mentionerName: actor }, db);
      }
    },
    // Only the first successful commit can reach this path. Never call the
    // device provider from an open transaction or retry on uncertain delivery.
    afterCommit: async () => {
      if (!devices || !await live()) return { deviceAlerts: "held" };
      const current = await prisma.propertyTransaction.findFirst({
        where: { id: sale.id, agencyId: sale.agencyId, progressionBusinessId: sale.progressionBusinessId,
          assignedUserId: sale.assignedUserId, agentUserId: sale.agentUserId, activeBuyerRoundId: sale.activeBuyerRoundId,
          propertyAddress: sale.propertyAddress, isDemo: false, status: sale.status },
        select: { id: true },
      });
      if (!current) return { deviceAlerts: "skipped" };
      const { author, team } = await people(prisma, file, audience);
      const same = recipients.every(({ kind, person }) => kind === "reply" ? author?.id === person.id :
        team.some(p => p.id === person.id && p.name === person.name));
      if (!same) return { deviceAlerts: "skipped" };
      const { pushNoteReply, pushNoteMention } = await import("@/lib/agent/push-events");
      for (const { kind, person } of recipients) {
        const common = { userId: person.id, transactionId: sale.id, propertyAddress: sale.propertyAddress };
        if (kind === "reply") await pushNoteReply({ ...common, replierName: actor });
        else await pushNoteMention({ ...common, mentionerName: actor });
      }
      return { deviceAlerts: "requested" };
    },
  };
}
