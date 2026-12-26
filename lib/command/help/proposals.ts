import type {Copy,Guide} from "./registry";
export type Rename={file:string;before:string;after:string};

// Suggest only literal labels changed on a single line with otherwise identical markup.
export function labelChanges(file:string,diff:string):Rename[]{
  const changes:Rename[]=[];
  for(const hunk of diff.split(/^@@.*@@.*$/m).slice(1)){
    const lines=hunk.split(/\r?\n/).filter(line=>/^[+-]/.test(line));
    if(lines.length!==2||!lines[0].startsWith("-")||!lines[1].startsWith("+"))continue;
    const [a,b]=lines.map(line=>line.slice(1).trim());
    // Accept a changed validation message, route or time limit only when the
    // surrounding expression is unchanged and the guide quotes the same text.
    const literal=/((?:throw new Error\(|\b(?:message|error|placeholder|description|href|path|to|helperText)\s*[:=]\s*|\b(?:redirect|toast|push|replace)\()\s*["'\x60])([^"'\x60$<>{}\n]{3,150})(?=["'\x60])/g;
    for(const match of a.matchAll(literal)){
      const i=match.index!+match[1].length,before=match[2],end=a.slice(i+before.length);
      if(!b.startsWith(a.slice(0,i))||!b.endsWith(end))continue;
      const after=b.slice(i,-end.length);
      if(!/^[^"'\x60$<>{}\n]{3,150}$/.test(after)||before===after||/(@|https?:|token|secret|password=)/i.test(before+after))continue;
      changes.push({file,before,after});
    }
    for(const m of a.matchAll(/\b\d{1,3} (?:working )?(?:minutes?|hours?|days?|weeks?|months?)\b/g)){
      const i=m.index!,end=a.slice(i+m[0].length);
      if(!b.startsWith(a.slice(0,i))||!b.endsWith(end))continue;
      const after=b.slice(i,end? -end.length:undefined);
      if(/^\d{1,3} (?:working )?(?:minutes?|hours?|days?|weeks?|months?)$/.test(after)&&m[0]!==after)changes.push({file,before:m[0],after});
    }
    for(const match of a.matchAll(/(?:\b(?:label|title|aria-label)="|>)([A-Z][a-zA-Z ’'-]{2,54})(?="|<)/g)){
      const before=match[1], i=match.index!+match[0].length-before.length;
      const end=a.slice(i+before.length);
      if(!b.startsWith(a.slice(0,i))||!b.endsWith(end))continue;
      const after=b.slice(i,-end.length);
      if(/^[A-Z][a-zA-Z ’'-]{2,54}$/.test(after)&&before!==after)changes.push({file,before,after});
    }
  }
  return changes.filter((v,i)=>changes.findIndex(x=>x.before===v.before&&x.after===v.after)===i);
}
export function suggest(g:Guide,copy:Copy,changes:Rename[]){
  const relevant=changes.filter(x=>g.evidence.includes(x.file));
  return g.parts.flatMap(({key})=>{
    const text=copy[key];
    if(!text)return [];
    const matches=relevant.filter(x=>text.includes(x.before));
    if(matches.length!==1)return [];
    const change=matches[0], at=text.indexOf(change.before);
    if(at!==text.lastIndexOf(change.before)||/[a-zA-Z]/.test(text[at-1]??"")||/[a-zA-Z]/.test(text[at+change.before.length]??""))return [];
    return [{key,...change,text,replacement:text.replace(change.before,change.after)}];
  });
}
