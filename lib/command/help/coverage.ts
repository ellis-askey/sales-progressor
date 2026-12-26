import {guides} from "./registry";
export type Change={file:string;reason:string;ids:string[];question:string};
export type Inventory=Record<string,string>;
export function watched(file:string){
  return /^(app|components|lib|prisma)\//.test(file)&&/\.(tsx?|jsx?|prisma|sql)$/.test(file)
    && !/^(app|components|lib)\/(dev|command|admin|portal|buyer|seller|boardwalk|marketing|internal|demo|public|test|design-lab)(\/|$)/.test(file)
    && !/(__tests__|__fixtures__|\.generated\.|\.spec\.|\.test\.|\/polish\/|\/migrations\/\d+_\w*help\w*\/)/.test(file);
}
export function assess(previous:Inventory,now:Inventory):Change[]{
  const changes:Change[]=[];
  for(const file of new Set([...Object.keys(now),...Object.keys(previous)])){
    if(previous[file]===now[file])continue;
    const ids=guides.filter(g=>g.evidence.includes(file)).map(g=>g.id);
    const route=/\/page\.tsx?$/.test(file);
    const name=file.replace(/\/(page|route|index)\.tsx?$/,"").split("/").pop()!
      .replace(/\.[^.]+$/,"").replace(/([a-z])([A-Z])/g,"$1 $2").replace(/[-_]/g," ").toLowerCase();
    const reason=!now[file]?"Removed or relocated":!previous[file]?(route?"New page":"New functionality to check"):
      /permission|access|authori[sz]|flag|session/.test(file)?"Check eligibility":
      /cron|automat|jobs|schedule/.test(file)?"Check automatic behaviour":ids.length?"Review existing guidance":"Check for missing guidance";
    changes.push({file,reason,ids,question:!now[file]?"Where should users go now?":
      route?"How do I use "+name+"?":"Does this change what people can do, who can do it or what happens next?"});
  }
  return changes.sort((a,b)=>a.file.localeCompare(b.file));
}
