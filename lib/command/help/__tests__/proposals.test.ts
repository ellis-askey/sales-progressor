import {guides} from "../registry";
import {labelChanges,suggest} from "../proposals";
import {forReader} from "../../../help/filter";

test("scoped suggestions never apply themselves or touch unrelated guides",()=>{
  const guide=guides.find(g=>g.id==="completion.confirm")!;
  const file=guide.evidence[0];
  const diff="@@ -2 +2 @@\n-<Button>Complete file</Button>\n+<Button>Confirm sale</Button>";
  const changes=labelChanges(file,diff);
  const copy={answer:"Choose Complete file."};
  expect(suggest(guide,copy,changes)[0]?.replacement).toEqual("Choose Confirm sale.");
  expect(copy.answer).toEqual("Choose Complete file.");
  expect(suggest(guides[0],copy,changes)).toEqual([]);
  expect(labelChanges(file,diff+"\n+newWorkflow()")).toEqual([]);
  expect(suggest(guide,{answer:"Complete files"},changes)).toEqual([]);
});
test("help for a sale does not promote an unrelated subpage",()=>{
  const ids=["help.w052","help.w053"];
  const rows=ids.map(guide=>({guide,version:1,fingerprint:"current",copy:{title:"Title",answer:"Answer",start:"Start",finish:"Finish",retry:"Retry"}}));
  const results=forReader(rows,Object.fromEntries(ids.map(id=>[id,"current"])),{person:"director",queue:true,news:false,mailbox:false,migration:false,messages:false,file:"sample",first:false,hasClients:true,path:"/agent/transactions/sample/reminders"});
  expect(results.map(x=>x.relevant)).toEqual([true,false]);
});
