export const entryPages = {
  "help.w001":"Registration", "help.w004":"Finish sign-up",
  "help.w005":"Director invitation", "help.w006":"Negotiator invitation",
  "help.w007":"Move invitation", "help.w047":"Chain invitation"
} as const;
export type EntryId=keyof typeof entryPages;
export function isEntry(id:string):id is EntryId{return Object.hasOwn(entryPages,id)}
