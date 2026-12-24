import {chains} from "@/app/dev/canonical/hub-chain-fixtures";
import {setupDecision,chainWork,dueCheck} from "@/lib/hub-chain-actions";
import {CHECK_IN_STEPS} from "@/lib/chain/check-in-steps";

const signals={first:null,purchase:null,selling:null,saleFunds:false,onward:null,linked:false,pending:false,confirmed:false};
const file={transactionId:"sale",title:"Home",place:"Town",photo:null,linked:false};
const queueSale={canConfirmNoChain:true,chainSetupPending:false,noChainConfirmedAt:null,resurfaced:false};
const input={setup:setupDecision(signals),now:Date.now(),file,expected:null};
const scenario=(name:string)=>chains(name,false);
test("only the existing setup queue can authorise no-chain confirmation",()=>{
  expect(chainWork(input)).toBeNull();
  expect(chainWork({...input,queueSale})?.canConfirm).toBe(true);
  expect(chainWork({...input,queueSale:{...queueSale,canConfirmNoChain:false}})?.canConfirm).toBe(false);
  expect(chainWork({...input,queueSale:{...queueSale,noChainConfirmedAt:"2026-01-01"}})).toBeNull();
  expect(chainWork({...input,queueSale:{...queueSale,noChainConfirmedAt:"2026-01-01",resurfaced:true,canConfirmNoChain:false},
    setup:setupDecision({...signals,confirmed:true,onward:true})})).toMatchObject({canConfirm:false,headline:"Chain position changed",directions:["above"]});
});
test("linked dependencies remain actionable after the first add",()=>{
  expect(scenario("One side linked")[0]).toMatchObject({linked:true,directions:["above"],canConfirm:false});
  expect(scenario("Setup and readiness")[0]).toMatchObject({pending:true,category:"Setup",exchange:{total:5},canConfirm:false});
});
test.each(["Only our sale","Already chain-free","Recent update","Recently contacted","Ready neighbour"])("%s leaves no idle action",name=>{
  expect(scenario(name)).toEqual([]);
});
test("all due neighbours are available and a missing agent can still be reviewed",()=>{
  const [two]=scenario("Two check-ins");
  expect(two.checks?.map(c=>c.address)).toEqual(["10 Duke Street","8 Harbour View"]);
  expect(scenario("Missing agent details")[0].detail).toContain("No contact details");
});
test("exchange readiness never hides a separate actionable check-in",()=>{
  const [row]=scenario("Check-in and readiness");
  expect(row.exchange?.total).toBe(5);
  expect(row.checks).toHaveLength(1);
  const [ready]=scenario("All ready");
  const current=chainWork({...input,file:{...file,linked:true},exchange:ready.exchange,
    checks:[{row:row.checks![0],age:12}]});
  expect(current?.checks).toBeUndefined();
  expect(current?.priority).toBe(0);
});
test("a stale check-in requires known current steps, not just an equal count",()=>{
  const row=scenario("Two check-ins")[0].checks![0];
  const link={createdAt:new Date(0),lastAgentChasedAt:null,exchangeReadyConfirmedAt:null};
  const keys=CHECK_IN_STEPS.map(s=>s.key);
  expect(dueCheck({...row,steps:keys},link,Date.now())).toBeNull();
  expect(dueCheck({...row,steps:["obsolete",...keys.slice(1)]},link,Date.now())).not.toBeNull();
  expect(dueCheck({...row,ourTransactionId:null},link,Date.now())).toBeNull();
  expect(dueCheck({...row,lastUpdateAt:"bad date"},link,Date.now())).toBeNull();
});
test("combined preview uses the same linked property in setup and readiness",()=>{
  const [item]=scenario("Setup and readiness");
  expect(item.exchange?.push.rows.map(row=>row.address)).toContain(item.buyer.name);
});
