import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type {Rename} from "./proposals";
import { guides } from "./registry";
export async function collectEvidence(){
  const source = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0,12) || "local";
  const sources = new Map<string,Promise<string>>();
  const fingerprints = Object.fromEntries(await Promise.all(guides.map(async guide => {
    try {
      const hash = createHash("sha256").update(JSON.stringify(guide));
      for (const path of guide.evidence) {
        if (!sources.has(path)) sources.set(path,readFile(path,"utf8"));
        const text = await sources.get(path)!;
        hash.update(text.replaceAll("\r\n","\n"));
      }
      return [guide.id, hash.digest("hex")] as const;
    } catch { return [guide.id, ""] as const; }
  })));
  return {source, fingerprints,changes:[] as Rename[],pending:[] as import("./coverage").Change[]};
}


export async function evidence(){
  if(process.env.NODE_ENV!=="production"){
    const current=await collectEvidence();
    try{
      const saved=JSON.parse(await readFile(".help-evidence.json","utf8"));
      current.pending=saved.pending??[];
      current.changes=(saved.changes??[]).filter((x:Rename)=>guides.some(g=>g.evidence.includes(x.file)&&current.fingerprints[g.id]===saved.fingerprints[g.id]));
    }catch{ /* A fresh checkout has no generated proposals yet. */ }
    return current;
  }
  try {
    const data=JSON.parse(await readFile(".help-evidence.json","utf8"));
    if(data.source===(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0,12)||"local"))
      return data as Awaited<ReturnType<typeof collectEvidence>>;
  } catch { /* No matching build evidence. Withhold the instructions. */ }
  return {source:"unavailable",fingerprints:{} as Record<string,string>};
}
