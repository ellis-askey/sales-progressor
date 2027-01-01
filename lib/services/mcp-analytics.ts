import "server-only";
import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@prisma/client";
import type { AccessScope } from "@/lib/security/access-scope";
import type { McpPrisma } from "@/lib/mcp/db/canonical-client";
import { activityCopy } from "@/lib/mcp/secure-copy";
import { londonDayBounds, toUKDateStr } from "@/lib/utils";
import { getAgentTransactions, getAgencyTeam, completionFileWhere } from "./agent";
import { referralStatsFromWhere, brokerReferralStatsFromWhere } from "./analytics";
import { mcpActivityScope } from "./mcp-bell";

type Row = Awaited<ReturnType<typeof getAgentTransactions>>[number];
type Item = Pick<Row,"createdAt"|"status"|"exchangedAt"|"hasExchanged"|"hasCompleted"|"purchasePrice"|
  "agentFeeAmount"|"agentFeePercent"|"agentFeeIsVatInclusive"|"expectedExchangeDate">;
type Period="week"|"month"|"year"|"all";
const day = 86_400_000;

// TSP's period selector is based on submission time. Its average speed uses
// the exchange date instead. The current month's forecast ignores the selector.
const startOf = (year:number,month:number,date=1) => londonDayBounds(new Date(Date.UTC(year,month,date,12))).start;
function periods(now:Date,period:Period) {
  const [year,m,d]=toUKDateStr(now).split("-").map(Number);
  const month=m-1;
  const monthStart=startOf(year,month), nextMonth=startOf(year,month+1);
  if (period==="all") return {monthStart,nextMonth,since:null,previous:null};
  if (period==="week") {
    // Same local wall time seven days ago. TSP compares with the previous
    // seven complete days, ending at midnight at the start of that date.
    const end=startOf(year,month,d-7);
    const hour=Number(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/London",hour:"2-digit",hourCycle:"h23"}).format(now));
    const dayLength=+startOf(year,month,d-6)-+end;
    // As with Date.setDate, prefer the earlier repeated hour and move a
    // skipped time forward by the clock change.
    const correction=hour>=2 ? dayLength-day : 0;
    const since=new Date(+end+hour*3600000+(+now%3600000)+correction);
    return {monthStart,nextMonth,since,previous:{start:startOf(year,month,d-14),end}};
  }
  const since=period==="month" ? monthStart : startOf(year,0);
  return {monthStart,nextMonth,since,previous:{start:period==="month"?startOf(year,month-1):startOf(year-1,0),end:since}};
}

function fee(t:Item) {
  const agreed=t.agentFeeAmount ?? (t.agentFeePercent!=null && t.purchasePrice!=null
    ? Math.round(t.purchasePrice*Number(t.agentFeePercent)/100) : null);
  return agreed==null ? null : t.agentFeeIsVatInclusive ? agreed : Math.round(agreed*1.2);
}
function amounts(items:Item[],read:(t:Item)=>number|null) {
  const values=items.map(read).filter((v):v is number=>v!==null);
  const totalPence=values.length ? values.reduce((a,b)=>a+b,0) : null;
  return {known:values.length,missing:items.length-values.length,totalPence,
    averagePence:totalPence===null ? null : Math.round(totalPence/values.length)};
}
const percent=(a:number,b:number)=>b ? Math.round(a/b*100) : null;
function speed(items:Item[]) {
  const dated=items.filter(t=>t.hasExchanged && t.exchangedAt);
  return {count:dated.length,averageDays:dated.length ?
    Math.round(dated.reduce((sum,t)=>sum+(+t.exchangedAt! - +t.createdAt)/day,0)/dated.length) : null};
}
function results(rows:Item[],includeFees:boolean) {
  const exchanged=rows.filter(t=>t.hasExchanged),completed=rows.filter(t=>t.hasCompleted);
  const price=(t:Item)=>t.purchasePrice;
  return {submitted:rows.length,exchanged:exchanged.length,completed:completed.length,
    percentExchanged:percent(exchanged.length,rows.length),percentOfExchangedCompleted:percent(completed.length,exchanged.length),
    submittedValue:amounts(rows,price),exchangedValue:amounts(exchanged,price),
    ...(includeFees ? {feesIncludingVat:amounts(rows,fee),exchangedFeesIncludingVat:amounts(exchanged,fee)} : {})};
}

export function performanceReport(items:Item[],period:Period,now:Date,includeFees:boolean) {
  const {since,previous,monthStart,nextMonth}=periods(now,period);
  const window=since ? items.filter(t=>t.createdAt>=since) : items;
  const earlier=previous && since && items.some(t=>t.createdAt<since)
    ? results(items.filter(t=>t.createdAt>=previous.start && t.createdAt<previous.end),includeFees) : null;
  const thisMonth=items.filter(t=>!t.hasExchanged && !t.hasCompleted && t.expectedExchangeDate &&
    t.expectedExchangeDate>=monthStart && +t.expectedExchangeDate<=+nextMonth-1000);
  return {
    period,since,asOf:now,visibleFiles:items.length,
    current:results(window,includeFees),
    previous:earlier && previous ? {...previous,...earlier} : null,
    speedToExchange:speed(items.filter(t=>t.exchangedAt && (!since || t.exchangedAt>=since) && t.exchangedAt<now)),
    ...(includeFees ? {thisMonthForecast:{month:toUKDateStr(monthStart).slice(0,7),files:thisMonth.length,
      feesIncludingVat:amounts(thisMonth,fee)},activeMissingFee:items.filter(t=>t.status==="active" && fee(t)===null).length} : {}),
    note:"TSP Analytics. Current outcomes of files submitted in the selected period, including withdrawn files. Average speed uses the exchange date. A week rolls back seven days. The previous comparison covers a complete period. UK time. Amounts in pence. Missing values stay unknown."+
      (includeFees?" Fees include VAT. The forecast uses the current month regardless of period. Active files missing a fee cover the whole view.":" Agency fees are omitted."),
  };
}

// The two leaderboards use different people and denominators. The independent
// board period narrows flow counts only. Live pipeline columns keep every date.
type Person = NonNullable<Row["assignedUser"]>;
function group(rows:Row[],by:"assignedUser"|"agentUser") {
  const groups=new Map<string,Row[]>();
  for (const row of rows) {
    const person=row[by];
    if (!person) continue;
    if (!groups.has(person.id)) groups.set(person.id,[]);
    groups.get(person.id)!.push(row);
  }
  return groups;
}
export function board(rows:Row[],team:Person[],period:Exclude<Period,"week">,now:Date,progression:boolean) {
  const {since}=periods(now,period);
  const by=progression?"assignedUser":"agentUser";
  const all=group(rows,by);
  const roster=progression ? Array.from(all.values(),items=>items[0].assignedUser!) : team;
  if (roster.length<2 || !rows.length) return [];
  return roster.map(person=>{
    const live=all.get(person.id) ?? [];
    const flow=since ? live.filter(t=>t.createdAt>=since) : live;
    const exchanged=flow.filter(t=>t.hasExchanged);
    const pipeline=progression ? live.filter(t=>t.status==="active") : live.filter(t=>!t.hasExchanged && !t.hasCompleted);
    const identity={memberRef:person.id,name:activityCopy(person.name),role:person.role};
    const common={...identity,exchanged:exchanged.length,
      pipelinePence:pipeline.reduce((sum,t)=>sum+(t.purchasePrice ?? 0),0)};
    if (progression) {
      const withdrawn=flow.filter(t=>t.status==="withdrawn" && !t.hasExchanged).length;
      return {...common,progressing:pipeline.length,completed:flow.filter(t=>t.hasCompleted).length,
        speedDays:speed(exchanged).averageDays,successPercent:percent(exchanged.length,exchanged.length+withdrawn)};
    }
    return {...common,submitted:flow.length,conversionPercent:percent(exchanged.length,flow.length),
      averageFeePence:amounts(flow,fee).averagePence,exchangedFeesPence:amounts(exchanged,fee).totalPence};
  });
}

type Query={
  view:"analytics"|"salesTeam"|"progressionTeam"|"solicitorReferrals"|"brokerReferrals";
  period?:Period;
  memberRef?:string;
  offset?:number;
  limit?:number;
};

function page<T>(rows:T[],{offset=0,limit=25}:Query) {
  return {total:rows.length,rows:rows.slice(offset,offset+limit),nextOffset:offset+limit<rows.length ? offset+limit : null};
}
const denied={available:false,note:"This Analytics selection is unavailable for your current TSP view. No figures returned."};

// No document, signed token or fee export content is placed in chat.
// The director can download the file directly from TSP after signing in.
function openPage(baseUrl:string,period:Period,memberRef?:string) {
  const base=new URL(baseUrl);
  if (base.username || base.password || (base.protocol!=="https:" &&
    !(base.protocol==="http:" && ["localhost","127.0.0.1","[::1]"].includes(base.hostname)))) return {};
  const path=new URL("/agent/analytics",base.origin);
  path.searchParams.set("period",period);
  if (memberRef) path.searchParams.set("user",memberRef);
  return {openInTsp:path.href};
}

export async function readAnalyticsReport(mcp:McpPrisma,scope:AccessScope,userId:string,query:Query,baseUrl:string) {
  const {view,memberRef}=query;
  const summary=view==="analytics";
  const referrals=view==="solicitorReferrals" || view==="brokerReferrals";
  const period=query.period ?? (summary ? "month" : "all");
  if ((referrals && query.period) || (!summary && (memberRef || period==="week")) ||
    (summary && (query.offset!==undefined || query.limit!==undefined))) return denied;

  const {live,vis,files}=await mcpActivityScope(mcp,scope,userId);
  const agency=!!live.agencyId && !live.progressionBusinessId && (live.role==="director" || live.role==="negotiator");
  const director=agency && live.role==="director";
  const salesTeam=agency && (director || vis.seeAll);
  if ((!agency && live.role!=="sales_progressor") || (referrals && !director) ||
      ((memberRef || view==="salesTeam") && !salesTeam)) return denied;

  const team=memberRef || view==="salesTeam" ? await getAgencyTeam(live.agencyId!,vis.firmName) : [];
  const selected=memberRef ? team.find(t=>t.id===memberRef) : undefined;
  if (memberRef && !selected) return denied;
  const guard:Prisma.PropertyTransactionWhereInput={AND:[
    files,{isDemo:false,status:{not:"draft"}},
    ...(selected ? [{OR:[{agentUserId:selected.id},{assignedUserId:selected.id}]}] : []),
  ]};
  const allowed=await mcp.withScopeAndActor(scope,userId,tx=>tx.propertyTransaction.findMany({
    where:completionFileWhere(vis,guard),select:{id:true},
  }));
  const ids=allowed.map(t=>t.id);
  const where:Prisma.PropertyTransactionWhereInput={AND:[guard,{id:{in:ids}}]};
  const filtered=completionFileWhere(vis,where);
  async function recheck() {
    const fresh=await mcpActivityScope(mcp,scope,userId);
    if (!isDeepStrictEqual(live,fresh.live) || !isDeepStrictEqual(vis,fresh.vis)) throw new Error();
    const current=await mcp.withScopeAndActor(scope,userId,tx=>tx.propertyTransaction.count({
      where:{AND:[filtered,fresh.files]},
    }));
    if (current!==ids.length) throw new Error();
  }

  if (referrals) {
    const list=view==="brokerReferrals" ? await brokerReferralStatsFromWhere(filtered,true) :
      await referralStatsFromWhere(filtered);
    await recheck();
    return {view,available:true,...page(list.map(({firmName,referralCount,feeExpectedPence,feeReceivedPence,pendingCount})=>
      ({firmName:activityCopy(firmName),referralCount,feeExpectedPence,feeReceivedPence,pendingCount})),query),
      note:"Director only. All dates in the permitted file view. Expected and received income is in pence excluding VAT. Broker totals include both buyer and onward referrals. A missing fee contributes zero."};
  }
  const now=new Date();
  const rows=await getAgentTransactions(vis,where);
  await recheck();
  if (!rows.length && ids.length) throw new Error();
  if (summary) {
    const report=performanceReport(rows,period,now,agency);
    return {view,available:true,...report,...openPage(baseUrl,period,selected?.id),
      ...(selected ? {member:activityCopy(selected.name)} : {}),
      ...(director ? {exportInstructions:"Download the CSV from Analytics in TSP. Check the signed-in account, period and any team filter. Exports use TSP’s own visibility."} : {})};
  }
  if (period==="week") return denied;
  const progression=view==="progressionTeam";
  const leaderboard=board(rows,team,period,now,progression);
  return {view,available:leaderboard.length>1,period,...page(leaderboard,query),
    note:"The board needs at least two people. It has its own period, all time by default. Pipeline values cover all dates. Amounts in pence. "+
      (progression ? "Assigned members. Success counts exchanges out of exchanges and withdrawals before exchange. Progressing counts active files." :
        "Sales agreed by each team member. Conversion counts exchanges out of submissions. Recorded agency fees include VAT.")};
}
