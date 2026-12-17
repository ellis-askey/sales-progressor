"use client";
import {BusinessTeamView} from "@/components/progression/BusinessTeamView";
import {BusinessIdentityForm} from "@/components/progression/BusinessIdentityForm";
import {BusinessVatForm} from "@/components/progression/BusinessVatForm";
import {BusinessBillingPointForm} from "@/components/progression/BusinessBillingPointForm";
import {BusinessAutomationForm} from "@/components/progression/BusinessAutomationForm";
import {InvoiceScheduleForm} from "@/components/progression/InvoiceScheduleForm";
import {BusinessWorkspace} from "@/components/progression/BusinessWorkspace";
export function ClientTeamSpecimen({part,state}:{part?:string;state?:string}={}){
  const on=state!=="Off";
  const registered=state!=="Not registered";
  const identity=<BusinessIdentityForm demo initialName="Example Progression" initialShortName={state==="Short name"?"Example":""}/>;
  const team=<BusinessTeamView demo glass team={["Alex","Robin","Sam","Casey"].map((name,i)=>({
    id:String(i),name,email:name.toLowerCase()+"@example.test",image:null,imageFocusX:50,imageFocusY:50,
    role:i?"progressor" as const:"owner" as const,isYou:!i,canViewAllFiles:!i,pending:i===2,removed:i===3,
  })).filter(m=>m.isYou||(state==="Pending invitations"?m.pending:state==="Removed members"?m.removed:state!=="Owner only"))}/>;
  const vat=<BusinessVatForm demo initialRegistered={registered} initialVatNumber={registered?"Example":""} initialRatePercent="20"/>;
  const billingPoint=<BusinessBillingPointForm demo initialBillAtCompletion={state==="At completion"}/>;
  const schedule=<InvoiceScheduleForm demo initialAutoMonthly={state==="Automatic"} initialRemindDayBefore={state==="Reminders"}/>;
  const automation=<BusinessAutomationForm demo initial={{client:on,solicitor:on,enquiries:on,weekly:on,chain:false,autoChainInvites:false}}/>;
  const forms:Record<string,React.ReactNode>={team,businessIdentity:identity,vat,billingPoint,schedule,automation};
  if(part&&forms[part])return <div className="bw">{forms[part]}</div>;
  return <BusinessWorkspace demo directoryOnly={part==="directory"} name="Example Progression" {...{team,identity,vat,automation}} invoices={<>{billingPoint}{schedule}</>}/>;
}
