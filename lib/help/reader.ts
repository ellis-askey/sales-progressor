export type Article = {
  id:string; version:number; title:string; answer:string; area:string; keywords:string[];
  steps:string[]; retry:string; href?:string; priority?:number; relevant:boolean;
};
const ignore=new Set("the how can do what when why are for and from this with have where my does you your who into".split(" "));
const synonyms:Record<string,string>={
  password:"password",login:"sign",signin:"sign",log:"sign",pin:"code",mail:"email",outbox:"queued",
  postpone:"move",delay:"move",reschedule:"move",move:"move",vendor:"seller",purchaser:"buyer",
  deal:"sale",property:"sale",file:"sale",task:"todo",job:"todo",chase:"reminder",chasing:"reminder",
  notification:"alert",mobile:"phone",bill:"invoice",billing:"invoice",finish:"complete",completion:"complete",
  solicitor:"solicitor",lawyer:"solicitor",fee:"price",cost:"price",mos:"memorandum",remove:"delete"
};
function words(input:string){
  return input.toLowerCase().replace(/to[ -]do/g,"todo").split(/[^a-z0-9]+/).filter(w=>w.length>2&&!ignore.has(w))
    .map(w=>w.replace(/s$/,"")).map(w=>Object.hasOwn(synonyms,w)?synonyms[w]:w);
}
// Keep the same retirement checks for assistant search and ratings.
export function assistantArticles(items: Article[]) {
  return items.filter(article => article.id !== "help.w035" &&
      (article.id !== "help.w114" || ![article.title, article.answer, ...article.steps, article.retry]
        .some(text => /whats\s*app/i.test(text))));
}

export function searchHelp(items:Article[],query:string){
  const terms=[...new Set(words(query.slice(0,250)))];
  if(!terms.length)return query.trim()?[]:items;
  return items.map(item=>{
    const title=new Set(words(item.title+" "+item.keywords.join(" ")));
    const body=new Set(words([item.area,item.answer,...item.steps,item.retry].join(" ")));
    const hits=terms.map(w=>title.has(w)?8:body.has(w)?2:[...title].some(t=>t.startsWith(w))?4:0);
    const count=hits.filter(Boolean).length;
    return {item,score:count?hits.reduce<number>((a,b)=>a+b,0)+count*4+Number(item.relevant):0};
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score).map(x=>x.item);
}
