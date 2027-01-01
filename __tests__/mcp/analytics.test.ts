/** @jest-environment node */
import { performanceReport,board } from "@/lib/services/mcp-analytics";
type Item=Parameters<typeof performanceReport>[0][number];
const now=new Date("2027-01-12T12:00:00Z");
const file=(changes:Partial<Item>={}):Item=>({
  createdAt:new Date("2027-01-01T00:00:00Z"),status:"active",exchangedAt:null,hasExchanged:false,hasCompleted:false,
  agentFeeAmount:null,agentFeePercent:null,agentFeeIsVatInclusive:false,purchasePrice:null,expectedExchangeDate:null,
  ...changes,
});

it("counts December submissions and January exchanges in their own windows",()=>{
  const dec=file({createdAt:new Date("2026-12-20T00:00:00Z"),exchangedAt:new Date("2027-01-03T00:00:00Z"),hasExchanged:true});
  const jan=performanceReport([dec,file()],"month",now,true);
  expect(jan.current).toMatchObject({submitted:1,exchanged:0,percentExchanged:0,percentOfExchangedCompleted:null});
  expect(jan.previous).toMatchObject({submitted:1,exchanged:1,percentExchanged:100});
  expect(jan.speedToExchange).toEqual({count:1,averageDays:14});
  expect(jan.current.submittedValue).toMatchObject({known:0,missing:1,totalPence:null});
  expect(jan.activeMissingFee).toBe(2);
  expect(performanceReport([],"all",now,true).current.percentExchanged).toBeNull();
});

it("preserves zero, rounds a percentage before VAT and keeps the forecast independent",()=>{
  const price=12345678;
  const files=[
    file({createdAt:new Date("2026-11-01"),expectedExchangeDate:new Date("2027-01-25"),agentFeeAmount:37001}),
    file({agentFeeAmount:0,agentFeeIsVatInclusive:true,purchasePrice:0}),
    file({agentFeePercent:"1.2" as unknown as Item["agentFeePercent"],purchasePrice:price}),
    file({agentFeeAmount:131,agentFeeIsVatInclusive:true,hasExchanged:true}),
    file(),
  ];
  const january=performanceReport(files,"month",now,true);
  expect(january.thisMonthForecast?.feesIncludingVat.totalPence).toBe(44401);
  expect(january.current.feesIncludingVat).toMatchObject({known:3,missing:1,totalPence:Math.round(Math.round(price*.012)*1.2)+131});
  expect(january.current.exchangedFeesIncludingVat?.totalPence).toBe(131);
  expect(january.current.submittedValue.known).toBe(2);
  expect(performanceReport(files,"all",now,false).current).not.toHaveProperty("feesIncludingVat");
});

it.each([
  ["2026-03-29T10:30:00Z","2026-03-22T11:30:00Z"],
  ["2026-04-05T10:30:00Z","2026-03-29T10:30:00Z"],
  ["2026-10-25T11:30:00Z","2026-10-18T10:30:00Z"],
  ["2026-11-01T11:30:00Z","2026-10-25T11:30:00Z"],
])("uses UK calendar time and honours the inclusive rolling edge at %s",(stamp,expected)=>{
  const boundary=new Date(expected);
  const result=performanceReport([file({createdAt:boundary}),file({createdAt:new Date(+boundary-1)})],"week",new Date(stamp),true);
  expect(result.since).toEqual(boundary);
  expect(result.current.submitted).toBe(1);
  expect(result.previous?.submitted).toBe(0);
});

it("uses different sales and progression rosters, live values and success rates",()=>{
  const left={id:"a",name:"One",role:"director" as const};
  const right={id:"b",name:"Two",role:"negotiator" as const};
  const row=(changes:Partial<Item>,swap=false)=>({...file(changes),agentUser:swap?right:left,
    assignedUser:swap?left:right}) as Parameters<typeof board>[0][number];
  const rows=[
    row({hasExchanged:true,hasCompleted:true,status:"completed",exchangedAt:new Date("2027-01-04")}),
    row({status:"withdrawn"}),row({}),row({createdAt:new Date("2026-01-05"),purchasePrice:100}),
    row({},true),
  ];
  expect(board(rows,[left,right],"month",now,false)[0]).toMatchObject({
    memberRef:"a",submitted:3,exchanged:1,conversionPercent:33,pipelinePence:100,averageFeePence:null});
  expect(board(rows,[],"month",now,true)[0]).toMatchObject({
    memberRef:"b",exchanged:1,completed:1,progressing:2,successPercent:50,speedDays:3,pipelinePence:100});
  expect(board(rows,[left],"all",now,false)).toEqual([]);
});
