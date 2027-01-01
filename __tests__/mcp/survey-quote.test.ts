/** @jest-environment node */
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { surveyQuoteMessage } from "@/lib/email/survey-quote-link";
import { deliverSurveyQuote } from "@/lib/services/mcp-survey-quote";

jest.mock("@/lib/prisma", () => ({ prisma: { outboundMessage: { create: jest.fn() } } }));
jest.mock("@/lib/services/mcp-reviewed-sale", () => ({}));
jest.mock("@/lib/services/mcp-controls", () => ({}));
jest.mock("@/lib/email/agency-sender", () => ({}));
jest.mock("@/lib/email", () => ({ sendEmail: jest.fn(), isSuppressed: (r?: {suppressedBucket?: string}) => !!r?.suppressedBucket }));

const sent = sendEmail as unknown as jest.Mock;
const audit = prisma.outboundMessage.create as unknown as jest.Mock;
const link = "https://example.invalid/quote/held-only";
const quote: Parameters<typeof deliverSurveyQuote>[0] = {
  transactionId: "file", property: "Example Lane", name: "Test Buyer", buyerId: "buyer", actorUserId: "agent",
  live: true, version: "v1", route: { from: "office@example.invalid", to: "buyer@example.invalid",
    replyTo: "agent@example.invalid", audienceBucket: "tsp_outsourced" },
  preview: surveyQuoteMessage("Example Lane","Test","[Private quote link added by TSP]","Agent"),
  message: () => surveyQuoteMessage("Example Lane","Test",link,"Agent"),
};
const reload = jest.fn(async () => quote);
const run = () => deliverSurveyQuote(quote, reload);
beforeEach(() => {
  jest.resetAllMocks();
  sent.mockResolvedValue({sendRoute:"simulated"});
  audit.mockResolvedValue({id:"note"});
  reload.mockResolvedValue(quote);
});

test("only the private outgoing message contains the URL, no CC or BCC", async () => {
  const result = await run();
  expect(result).toEqual({delivery:"provider_accepted",recorded:true});
  expect(sent).toHaveBeenCalledTimes(1);
  expect(sent).toHaveBeenCalledWith({...quote.route,...quote.message()});
  expect(quote.message().text).toBe(quote.preview.text.replace("[Private quote link added by TSP]",link));
  expect(quote.message().subject).toBe("Get a survey quote for Example Lane");
  expect(quote.message().text).toContain("Hi Test,");
  expect(audit).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({transactionId:"file",contactIds:["buyer"],createdById:"agent",isAuditNote:true})}));
  expect(JSON.stringify([result,audit.mock.calls,quote.preview])).not.toMatch(/held-only|@example|\/quote\//);
});
test("a held review never upgrades to live",async()=>{
  expect(await deliverSurveyQuote({...quote,live:false},reload)).toEqual({delivery:"intercepted_held"});
  expect(reload).not.toHaveBeenCalled();
  expect(sent).not.toHaveBeenCalled();
});
test("a later change of state, visibility or mode blocks dispatch",async()=>{
  reload.mockResolvedValueOnce({...quote,version:"v2"}).mockResolvedValueOnce({...quote,live:false})
    .mockRejectedValueOnce(new Error("access lost"));
  for (let i=0;i<3;i++) expect(await run()).toEqual({delivery:"blocked"});
  expect(sent).not.toHaveBeenCalled();
  expect(audit).not.toHaveBeenCalled();
});
test("a blocked, uncertain or failed handoff never creates sent history or leaks errors",async()=>{
  sent.mockResolvedValueOnce({suppressedBucket:"tsp_outsourced"}).mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error(link));
  expect(await run()).toEqual({delivery:"suppressed"});
  expect(await run()).toEqual({delivery:"unconfirmed"});
  expect(await run()).toEqual({delivery:"unconfirmed"});
  expect(audit).not.toHaveBeenCalled();
});
test("loss of the timeline entry does not retry a provider handoff",async()=>{
  audit.mockRejectedValueOnce(new Error("save"));
  expect(await run()).toEqual({delivery:"provider_accepted",recorded:false});
  expect(sent).toHaveBeenCalledTimes(1);
});
