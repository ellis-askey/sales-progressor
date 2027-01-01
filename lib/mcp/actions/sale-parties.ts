import { z } from "zod";
import { safeActivityInput } from "../secure-copy";

const label = z.string().trim().min(1).max(160).refine(s => safeActivityInput(s) && !/[<>\r\n]/.test(s));
const header = { saleRef:z.string().min(1).max(128), reviewRef:z.string().min(1).max(128) };
export const positionFields = z.object({
  firstTimeBuyer:z.boolean().nullable().optional(),
  additionalProperty:z.boolean().nullable().optional(),
}).strict();
export const associationFields = z.object({
  name:label.nullable().optional(),contactName:label.nullable().optional(),
  phone:z.string().trim().min(1).max(40).regex(/^[+0-9 ()x.-]+$/i).refine(s=>s.replace(/\D/g,"").length>=5).nullable().optional(),
  email:z.string().trim().max(254).email().refine(safeActivityInput).nullable().optional(),
}).strict();
export const partyRequest = z.discriminatedUnion("section",[
  z.object({...header,section:z.literal("buyer_position"),operation:z.literal("update_position"),position:positionFields}).strict(),
  z.object({...header,section:z.literal("housing_association"),operation:z.literal("update_association"),association:associationFields}).strict(),
]);
export type PartyRequest = z.infer<typeof partyRequest>;
export const removalRequest = z.object({saleRef:z.string().min(1).max(128),contactId:z.string().min(1).max(128)}).strict();
export type RemovalRequest = z.infer<typeof removalRequest>;
