import { z } from "zod";

// Identity, the email contents and the suggested changes never come from the assistant.
export const emailDecision = z.object({
  saleRef: z.string().min(1).max(200),
  correspondenceRef: z.string().min(1).max(200),
  suggestionRef: z.string().min(1).max(128),
  decision: z.enum(["apply", "dismiss"]),
}).strict();

export type EmailDecision = z.infer<typeof emailDecision>;
