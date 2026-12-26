"use server";
import { readerSource } from "@/lib/help/reader-source";
import {issueReferral} from "@/lib/help/enquiries";
import {topicNames} from "@/lib/help/topics";
import { guides } from "@/lib/command/help/registry";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { readLibrary } from "@/lib/help/library";
import { requireSession } from "@/lib/session";

export async function beginSupport(guide:string,version:number){
  try{return await issueReferral(guide,version)}catch{return null}
}

export async function loadHelp(path:string){
  if(typeof path!=="string"||path.length>450)return null;
  return readLibrary(path.split(/[?#]/)[0]);
}

export async function helpSignal(event:string,guide:string,version:number){
  if(!["view","helpful","unhelpful","miss","support"].includes(event)||
     typeof guide!=="string"||guide.length>80||!Number.isSafeInteger(version))return false;
  const {user}=await requireSession();
  if(!["director","negotiator","sales_progressor"].includes(user.role)||user.viewAsOperatorId||user.demoSandboxTransactionIds?.length)return false;
  if(!["helpful","unhelpful"].includes(event)&&(await cookies()).get("cookie-consent")?.value!=="accepted")return false;
  if(event==="miss"&&(version!==0||guide!==""&&!guides.some(g=>guide==="topic:"+g.area)&&![...topicNames,"Other"].some(t=>guide==="topic:"+t)))return false;
  // No account, tenant, query, property, session or address is recorded.
  const n=await prisma.$executeRaw`INSERT INTO "HelpMetric" (guide,version,event)
    SELECT ${guide},${version}::int,${event} WHERE
    (${event}='miss' AND ${version}=0) OR EXISTS (
      SELECT FROM (${readerSource()}) r WHERE guide=${guide} AND version=${version})
    ON CONFLICT (guide,version,event,day) DO UPDATE SET total="HelpMetric".total+1`;
  return n===1;
}
