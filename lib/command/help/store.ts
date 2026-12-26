import "server-only";
import { cache } from "react";
import { evidence } from "./evidence";
export { evidence };
import { cookies, headers } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { hasSuperAdminPowers, isHybridSuperadmin } from "@/lib/agent-session";
import { VIEW_AS_COOKIE, VIEW_AS_PREVIEW_HEADER } from "@/lib/security/view-as";
import { isFounderEmail } from "@/lib/security/founder";
import { COOKIE_NAME, verifySession } from "@/lib/command/session";
import { SESSION_HARD_MAX_MS, STEP_UP_MAX_AGE_MS, IDLE_MAX_AGE_MS } from "@/lib/command/config";
import { commandDb } from "@/lib/command/prisma";
import { guides, type Revision, type Snapshot } from "./registry";

export const reviewer = cache(async function reviewer(){
  const [session,jar,h] = await Promise.all([getServerSession(authOptions),cookies(),headers()]);
  if (!session?.user?.id || !hasSuperAdminPowers(session) || !isFounderEmail(session.user.email)
      || session.user.viewAsOperatorId || jar.get(VIEW_AS_COOKIE)?.value || h.get(VIEW_AS_PREVIEW_HEADER)) return null;
  const user = await commandDb.user.findUnique({where:{id:session.user.id},select:{email:true,totpActivatedAt:true}});
  if (!user || user.email !== session.user.email) return null;
  if (!isHybridSuperadmin(session)) {
    if (!user.totpActivatedAt) return null;
    const step = verifySession(jar.get(COOKIE_NAME)?.value ?? "");
    const now = Date.now();
    if (!step || now-step.issuedAt > SESSION_HARD_MAX_MS || now-step.stepUpAt > STEP_UP_MAX_AGE_MS ||
      now-step.lastSeenAt > IDLE_MAX_AGE_MS) return null;
  }
  return session.user.id;
});

// Local source is available during development. Missing evidence fails closed,
// including in a packaged deployment without the referenced source files.
export async function readPilot():Promise<Snapshot>{
  if (!await reviewer()) throw Error("Command access required");
  const history = await commandDb.$queryRaw<Array<Omit<Revision,"createdAt"> & {createdAt:Date}>>`
    SELECT "guide", "version", "decision", "copy", "reason", "createdAt", "source", "fingerprint"
    FROM "HelpRevision" ORDER BY "version" DESC`;
  const releases=await commandDb.$queryRaw<{guide:string;version:number}[]>`SELECT guide,version FROM "HelpRelease"`;
  const metrics=await commandDb.$queryRaw<{guide:string;event:string;total:number}[]>`SELECT guide,event,sum(total)::int AS total FROM "HelpMetric" WHERE day>CURRENT_DATE-30 GROUP BY guide,event`;
  return {...await evidence(),releases,metrics,history:history.filter(r=>guides.some(g=>g.id===r.guide))
    .map(r=>({...r,createdAt:r.createdAt.toISOString()}))};
}
