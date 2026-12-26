import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { guides } from "../lib/command/help/registry";
import { inspectCoverage } from "./help-coverage";
import { labelChanges } from "../lib/command/help/proposals";
import { collectEvidence } from "../lib/command/help/evidence";

async function main(){
  const evidence=await collectEvidence();
  const pending=inspectCoverage();
  for(const p of pending)console.log(p.reason,p.file,p.ids.join(",")||p.question);
  if(process.argv.includes("--review"))return;
  if((process.argv.includes("--weekly")||process.argv.includes("--gate")||process.argv.includes("--pr"))&&pending.length)
    throw Error("Outstanding Help checks. See AGENTS.md. Review each file before merging.");
  const missing=guides.filter(g=>!evidence.fingerprints[g.id]);
  if(missing.length)throw Error("Missing Help evidence: "+missing.map(g=>g.id).join(", "));
  if(process.argv.includes("--build")||process.argv.includes("--propose")){
    const preview=process.argv.includes("--propose");
    const prior=process.env.VERCEL_GIT_PREVIOUS_SHA;
    const from=preview?"HEAD":prior&&/^[a-f0-9]{40}$/i.test(prior)?prior:"HEAD^1";
    try{
      const diff=execFileSync("git",["diff","--no-ext-diff","--no-renames","--unified=0",from,...preview?[]:["HEAD"],"--","app","components","lib"],{encoding:"utf8",maxBuffer:16000000,stdio:["ignore","pipe","ignore"]});
      for(const file of diff.split(/^diff --git /m)){
        const path=file.match(/^\+\+\+ b\/(.+\.tsx?)$/m)?.[1];
        if(!path||!guides.some(g=>g.evidence.includes(path)))continue;
        evidence.changes.push(...labelChanges(path,file));
      }
      console.log(evidence.changes.length,"potential label changes for Command review");
    }catch{console.warn("No comparable Git history. Review changed guides manually.")}

    writeFileSync(".help-evidence.json",JSON.stringify({...evidence,pending}));
    return;
  }
  const ci=process.argv.includes("--pr");
  const git=(...args:string[])=>execFileSync("git",args,{encoding:"utf8"}).split("\0").filter(Boolean);
  const changes=new Set([...git("diff","--no-renames","--name-only","-z",...(ci?["HEAD^1","HEAD"]:["HEAD"]),"--"),
    ...ci?[]:git("ls-files","--others","--exclude-standard","-z")]);
  const linked=new Set<string>();
  const affected=guides.filter(g=>g.evidence.some(p=>changes.has(p)));
  for(const g of affected){
    const files=g.evidence.filter(p=>changes.has(p));
    files.forEach(p=>linked.add(p));
    console.log(g.id,g.parts.map(p=>p.key).join(", "),files.join(", "));
  }
  const inspect=[...changes].filter(p=>/^(app|components|lib|prisma)\//.test(p)&&!linked.has(p)&&!p.includes("__tests__"));
  if(inspect.length)console.log("Review other changes manually",JSON.stringify(inspect));
  console.log(guides.length,"guides checked.",affected.length,"direct matches.",inspect.length,"other paths.");
  if(ci&&(affected.length||inspect.length)){
    const note=process.env.HELP_PR_BODY??"";
    if(!/^Help impact: (none|update|new|retire|investigate) — .{12,}$/im.test(note))
      throw Error("Include a Help impact decision and reason. See AGENTS.md.");
    if(/^Help impact: (update|retire) /im.test(note)){
      const ids=affected.filter(g=>!note.includes(g.id)).map(g=>g.id);
      if(ids.length)throw Error("List affected guides and their review decisions: "+ids.join(", "));
    }
    if(/^Help impact: new /im.test(note)&&!guides.some(g=>note.includes(g.id)&&affected.includes(g)))
      throw Error("Link the new feature to a registered guide and name it in the review.");
    if(/^Help impact: investigate /im.test(note))throw Error("Resolve open guidance questions before merging.");
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
