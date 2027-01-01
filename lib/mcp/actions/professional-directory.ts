import { z } from "zod";
import { safeActivityInput } from "../secure-copy";

const ref = z.string().min(1).max(128);
const name = z.string().trim().min(1).max(160).refine(s => safeActivityInput(s) && !/[<>\r\n]/.test(s));
const phone = z.string().trim().min(1).max(40).regex(/^[+0-9 ()x.-]+$/i).refine(s => /\d/.test(s));
const email = z.string().trim().max(254).email().refine(safeActivityInput);
const kind = z.enum(["solicitor", "broker"]);
const person = z.object({
  name,
  phone: phone.optional(),
  email: email.optional(),
  secondaryEmail: email.optional().describe("Private agency CC for a new solicitor only."),
}).strict();

// A firm and its first person are shared. A correction from the file is
// private to that agency. Keep the two operations mutually exclusive.
export const directoryEdit = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("new_firm"), kind, firmName: name, person: person.optional(),
  }).strict(),
  z.object({
    operation: z.literal("add_handler"), kind, firmId: ref,
    person: person.extend({ role: name.optional().describe("Job title for an existing solicitor firm only.") }),
  }).strict(),
  z.object({
    operation: z.literal("agency_details"), kind: z.literal("solicitor"), side: z.enum(["vendor", "purchaser"]),
    firmId: ref, handlerId: ref,
    changes: z.object({
      name: name.nullable().optional(), phone: phone.nullable().optional(),
      email: email.nullable().optional(), secondaryEmail: email.nullable().optional(),
    }).strict().describe("Only the fields to change. Null clears an agency variation. Omit unchanged fields."),
  }).strict(),
]);

export const professionalRequest = z.object({ saleRef: ref, directory: directoryEdit }).strict();
export type ProfessionalRequest = z.infer<typeof professionalRequest>;
