"use server";

import { isEntry } from "@/lib/help/entry";
import { hasReader } from "@/lib/command/help/availability";
import { z } from "zod";
import { commandDb } from "@/lib/command/prisma";
import { reviewer, readPilot, evidence } from "@/lib/command/help/store";
import { guides, validCopy, type Snapshot } from "@/lib/command/help/registry";

const input = z.object({
  decision:z.enum(["approved","draft","rejected","publish","withdraw"]),
  reason:z.string().trim().min(1).max(500),
  items:z.array(z.object({
    guide:z.string(), version:z.number().int().nonnegative(), fingerprint:z.string(),
    copy:z.record(z.string(), z.string().trim().min(1).max(900)).optional(),
  })).min(1).max(guides.length),
});
type Result = {snapshot:Snapshot} | {error:string};

export async function reviewHelp(raw:unknown):Promise<Result>{
  const actor = await reviewer();
  if (!actor) return {error:"Please sign in to your own Command account again."};
  const check = input.safeParse(raw);
  if(!check.success)return {error:"Check the text and add a reason for your decision."};
  const {items,decision,reason}=check.data;
  const {source,fingerprints}=await evidence();
  if(new Set(items.map(i=>i.guide)).size!==items.length ||
     items.some(i=>!guides.some(g=>g.id===i.guide) || i.fingerprint!==fingerprints[i.guide] ||
       (["approved","publish"].includes(decision) && !i.fingerprint)))return {error:"Evidence changed or is unavailable. Reload and check the affected guidance."};
  const conflict = "Someone changed this guidance. Reload and compare before trying again.";
  try {
    await commandDb.$transaction(async tx=>{
      for(const item of items.sort((a,b)=>a.guide.localeCompare(b.guide))){
        const guide=guides.find(g=>g.id===item.guide)!;
        const [existing]=await tx.$queryRaw<{version:number;decision:string;copy:Record<string,string>;fingerprint:string}[]>`
          SELECT version,decision,copy,fingerprint FROM "HelpRevision"
          WHERE guide=${item.guide} ORDER BY version DESC LIMIT 1 FOR UPDATE`;
        if(!existing&&(decision!=="draft"||item.version!==0||!item.fingerprint))throw Error(conflict);
        const last=existing??{version:0,decision:"draft",copy:{},fingerprint:item.fingerprint};
        if(last.version!==item.version)throw Error(conflict);
        if(decision==="publish" || decision==="withdraw"){
          if(decision==="publish"){
            if((!hasReader(guide)&&!isEntry(guide.id)) || last.decision!=="approved" || last.fingerprint!==item.fingerprint || !validCopy(guide,last.copy))throw Error(conflict);
            await tx.$executeRaw`INSERT INTO "HelpRelease" (guide,version) VALUES (${guide.id},${last.version})
              ON CONFLICT (guide) DO UPDATE SET version=EXCLUDED.version, "releasedAt"=CURRENT_TIMESTAMP`;
          }else{
            await tx.$executeRaw`DELETE FROM "HelpRelease" WHERE guide=${guide.id}`;
          }
          await tx.adminAuditLog.create({data:{adminUserId:actor,action:"help."+decision,targetType:"HelpRevision",targetId:guide.id,afterValue:{version:last.version},reason}});
          continue;
        }
        if(decision!=="draft" && last.decision!=="draft")throw Error(conflict);
        if(decision==="approved" && last.fingerprint!==item.fingerprint)throw Error("Save a fresh draft against the changed evidence before approval.");
        const copy=decision==="draft"?item.copy:last.copy;
        if(!copy || !validCopy(guide,copy))throw Error("Complete all fields before saving.");
        const version=last.version+1;
        await tx.$executeRaw`INSERT INTO "HelpRevision" (guide,version,decision,copy,reason,actor,source,fingerprint)
          VALUES (${guide.id},${version},${decision},${JSON.stringify(copy)}::jsonb,${reason},${actor},${source},${item.fingerprint})`;
        await tx.adminAuditLog.create({data:{adminUserId:actor,action:"help."+decision,targetType:"HelpRevision",
          targetId:guide.id,beforeValue:{version:last.version},afterValue:{version},reason}});
      }
    },{isolationLevel:"Serializable"});
  }catch(e){
    if(e instanceof Error && [conflict,"Complete all fields before saving.","Save a fresh draft against the changed evidence before approval."].includes(e.message))return {error:e.message};
    return {error:"Couldn’t confirm the save. Reload to check the latest version before retrying."};
  }
  try {return {snapshot:await readPilot()};}
  catch {return {error:"Saved. Reload to see the updated history."};}
}
