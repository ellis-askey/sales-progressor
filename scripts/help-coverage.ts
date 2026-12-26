import {createHash} from "node:crypto";
import {readdirSync,readFileSync,existsSync,writeFileSync} from "node:fs";
import {assess,watched,type Inventory} from "../lib/command/help/coverage";
import {guides} from "../lib/command/help/registry";

const manifest="lib/command/help/reviewed.json";
function scan(root:string,out:Inventory){
  for(const entry of readdirSync(root,{withFileTypes:true})){
    const file=root+"/"+entry.name;
    if(entry.isDirectory())scan(file,out);
    if(!entry.isFile()||!watched(file))continue;
    const source=readFileSync(file,"utf8").replaceAll("\r\n","\n");
    out[file]=createHash("sha256").update(source).digest("hex").slice(0,24);
  }
}
export function inspectCoverage(){
  const current:Inventory={};
  for(const root of ["app","components","lib","prisma"])scan(root,current);
  const reviewed:Inventory=existsSync(manifest)?JSON.parse(readFileSync(manifest,"utf8"),(_,v)=>typeof v==="string"?v.replaceAll(":",""):v):{};
  const changes=assess(reviewed,current);
  const args=process.argv.slice(2);
  if(args.includes("--review")){
    const [,decision,reason,...paths]=args;
    if(args[0]!=="--review"||!reason||reason.trim().length<16||!paths.length)throw Error("Use --review <none|retire|guide ID> \"reason for this decision\" <file ...>");
    for(const file of paths){
      const change=changes.find(x=>x.file===file);
      if(!change)throw Error("No pending change for "+file);
      if(decision==="retire"&&current[file])throw Error("Retire only removed files");
      if(!["none","retire"].includes(decision)&&!change.ids.includes(decision))throw Error("Link the guide to this file in the registry first: "+file);
      if(current[file])reviewed[file]=current[file];else delete reviewed[file];
    }
    const log="lib/command/help/decisions.jsonl";
    const record={decision,reason,files:paths.map(file=>[file,current[file]??null])};
    writeFileSync(log,JSON.stringify(record)+"\n",{flag:"a"});
    writeFileSync(manifest,JSON.stringify(Object.fromEntries(Object.keys(reviewed).sort().map(key=>[key,reviewed[key].match(/.{8}/g)!.join(":")])),null,2)+"\n");
    return assess(reviewed,current);
  }
  if(args.includes("--weekly")){
    const week=Math.floor(Date.now()/604800000);
    console.log("Weekly manual sample (one rotation every 13 weeks):",guides.filter((_,i)=>i%13===week%13).map(g=>g.id).join(", "));
  }
  return changes;
}
