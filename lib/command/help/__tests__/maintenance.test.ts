import {assess,watched} from "../coverage";
import {broadTopic} from "../../../help/topics";
import {labelChanges,suggest} from "../proposals";
import {guides} from "../registry";

test("new, removed and indirectly affected workflows remain visible",()=>{
  const page="app/agent/new-search/page.tsx";
  const changes=assess({"app/actions/completions.ts":"a","lib/flags.ts":"x","lib/a.ts":"a"},{[page]:"b","lib/flags.ts":"y","lib/a.ts":"a"});
  expect(changes).toHaveLength(3);
  expect(changes.find(p=>p.file===page)).toMatchObject({reason:"New page",ids:[]});
  expect(changes.find(p=>p.file.includes("completions"))?.ids).toContain("completion.confirm");
  expect(changes.find(p=>p.file.includes("flags"))?.reason).toBe("Check eligibility");
  expect(watched("app/agent/clients/page.tsx")).toBe(true);
  expect(watched("app/portal/[token]/page.tsx")).toBe(false);
  expect(watched("components/dev/Experiment.tsx")).toBe(false);
});
test.each([
  ['throw new Error("Choose a day")','throw new Error("Choose a working day")','Choose a day','Choose a working day'],
  ['href="/agent/old"','href="/agent/new"','/agent/old','/agent/new'],
  ['Wait 5 working days.','Wait 7 working days.','5 working days','7 working days']
])("specific, single changes propose a draft for %s",(a,b,old,next)=>{
  const g=guides[0];
  const changes=labelChanges(g.evidence[0],"@@ -1 +1 @@\n-"+a+"\n+"+b);
  expect(suggest(g,{answer:old},changes)[0].replacement).toBe(next);
});
test("ignore composite edits and private text",()=>{
  expect(labelChanges("a","@@ -1 +1 @@\n-foo({message:'Try again'})\n+bar({message:'Check the page'})")).toEqual([]);
  expect(broadTopic("customer@email.test https://example.org/password")).toBe("Other");
  expect(broadTopic("Sample name, AB1 2CD, keyS not showing")).toBe("Completions");
});
