import "server-only";
import { createHmac } from "node:crypto";

// Undo can restore an overdue date only on that exact saved revision.
export function restorationKey(id:string,user:string,version:string,day:string){
  const key=process.env.NEXTAUTH_SECRET;
  return key ? createHmac("sha256",key).update(JSON.stringify(["task-date-undo",id,user,version,day])).digest("base64url") : undefined;
}
