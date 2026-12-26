import { readerSource } from "@/lib/help/reader-source";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { broadTopic } from "./topics";

async function eligible(){
  if((await cookies()).get("cookie-consent")?.value!=="accepted")return null;
  const {user}=await requireSession();
  return !user.viewAsOperatorId&&!user.demoSandboxTransactionIds?.length&&["director","negotiator","sales_progressor"].includes(user.role)?user.id:null;
}

function signature(id:string,payload:string){
  const key=process.env.NEXTAUTH_SECRET;
  if(!key)throw Error("Unavailable");
  return createHmac("sha256",key).update(JSON.stringify(["help-referral",id,payload])).digest();
}

export async function issueReferral(guide:string,version:number){
  const user=await eligible();
  if(!user||typeof guide!=="string"||guide.length>70||!Number.isSafeInteger(version))return null;
  if(guide){
    const released=await prisma.$queryRaw<unknown[]>`SELECT 1 FROM (${readerSource()}) r WHERE guide=${guide} AND version=${version}`;
    if(!released.length)return null;
  }else if(version!==0)return null;
  const payload=JSON.stringify([guide,version,Date.now()+900000]);
  return JSON.stringify([payload,signature(user,payload).toString("hex")]);
}

export function referral(token:unknown,id:string):[string,number]|null{
  if(typeof token!=="string"||token.length>500)return null;
  try{
    const [body,mac]=JSON.parse(token);
    if(!timingSafeEqual(signature(id,body),Buffer.from(mac,"hex")))return null;
    const [guide,version,until]=JSON.parse(body);
    return until>Date.now()?[guide,version]:null;
  }catch{return null}
}

// Called only after a conversation has been created. Never pass the body to storage.
export async function recordEnquiry(userId:string,token:unknown,subject:string,body:string){
  if(await eligible()!==userId)return;
  const origin=referral(token,userId);
  const topic="topic:"+broadTopic(subject+" "+body);
  const [guide,version]=origin??["",0];
  await prisma.$executeRaw`INSERT INTO "HelpMetric" (guide,version,event)
    SELECT ${topic},0,'enquiry'
    UNION ALL SELECT ${guide},${version}::integer,'after_help' WHERE ${!!origin}
    ON CONFLICT (guide,version,event,day) DO UPDATE SET total="HelpMetric".total+1`;
}
