import {entryPages} from "../../../help/entry";
import {hasReader,canPreviewReader} from "../availability";
import {guides} from "../registry";
import {forReader, type Access} from "../../../help/filter";
import {searchHelp} from "../../../help/reader";
const a:Access={person:"director",queue:true,news:true,first:false,hasClients:false,mailbox:true,migration:true,messages:false,path:"/agent/hub"};
const copy={title:"How do I move a queued email?",answer:"Open the outbox",start:"Pick a message",finish:"Choose a date",retry:"Refresh"};
function read(guide:string,access=a,hash="match"){
  return forReader([{guide,version:1,copy,fingerprint:"match"}],{[guide]:hash},access);
}
test("MCP guidance requires current access and cannot start an empty authorisation request",()=>{
  expect(read("help.w114")).toHaveLength(0);
  for(const person of ["negotiator","director","owner","member"] as const){
    const result=read("help.w114",{...a,person,mcp:true});
    expect(result).toHaveLength(1);
    expect(result[0].href).toBeUndefined();
  }
});
test("only current guidance for accessible features reaches search",()=>{
  expect(read("help.w020")).toHaveLength(1);
  expect(read("help.w020",{...a,migration:false})).toHaveLength(0);
  expect(read("help.w020",a,"changed")).toHaveLength(0);
  expect(read("help.w001")).toHaveLength(0);
  expect(read("help.w034")).toHaveLength(0);
  expect(read("help.w080",{...a,person:"negotiator"})).toHaveLength(0);
});
test("question phrasing, synonyms, no hits and blank queries",()=>{
  const items=read("help.w109");
  expect(items).toHaveLength(1);
  expect(searchHelp(items,"How can I reschedule mail?")).toEqual(items);
  expect(searchHelp(items,"unrelated")).toEqual([]);
  expect(searchHelp(items,"")).toEqual(items);
});

test("Command reserves sign-up and invitation drafts and checks role restrictions",()=>{
  expect(guides.filter(g=>!hasReader(g)).map(g=>g.id)).toEqual(Object.keys(entryPages));
  const fees=guides.find(g=>g.id==="help.w026")!;
  expect(canPreviewReader(fees,"member")).toBe(false);
  expect(canPreviewReader(fees,"owner")).toBe(true);
});
