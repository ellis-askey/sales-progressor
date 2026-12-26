// Only these broad categories leave the browser. Never retain a query, message or unmatched word.
const subjects = [
  ["Sign-in & invitations", /\b(log ?in|sign ?in|password|invitation|invites?|2fa|authenticator|verification code)\b/],
  ["Billing", /\b(billing|invoices?|subscriptions?|vat|refund|payments?)\b/],
  ["Completions", /\b(complet\w*|exchange|keys?)\b/],
  ["Chains", /\b(chains?|links?|claim)\b/],
  ["Client care", /\b(callback|client care|contact frequency|voicemail)\b/],
  ["Communications", /\b(e?mails?|outlook|gmail|whatsapp|inbox|messages?)\b/],
  ["Reminders", /\b(reminders?|chas\w+|snooze)\b/],
  ["Enquiries", /\b(enquir\w+|inquir\w+)\b/],
  ["To Do", /\b(tasks?|to[ -]?dos?)\b/],
  ["Notifications", /\b(push|notifications?|alerts?)\b/],
  ["Documents", /\b(uploads?|documents?|attachments?|pdf)\b/],
  ["Access & teams", /\b(permissions?|access|roles?|colleagues?|teams?)\b/],
  ["Sales & files", /\b(sales?|property|properties|files?|milestones?|buyers?|sellers?|vendors?)\b/],
] as const;
export const topicNames=subjects.map(([name])=>name);
export function broadTopic(text:string):string{
  const normal=text.toLowerCase().slice(0,500).replace(/\S+@\S+|https?:\/\/\S+/g," ");
  return subjects.find(([,pattern])=>pattern.test(normal))?.[0]??"Other";
}
export const handoffKey="tsp.help.support";
