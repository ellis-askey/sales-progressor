/** @jest-environment node */
import { randomBytes } from "node:crypto";
import { welcomePreview, welcomeTest } from "@/app/actions/welcome-examples";
import { getSession, requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/email";
import { resolveBusinessOwner } from "@/lib/services/progression-clients";
import { welcomeContext } from "../context";
import { signupAddressKey } from "../signup-address";
import { examples } from "@/lib/email/welcome-examples";

jest.mock("@/lib/session", () => ({ requireSession: jest.fn(), getSession: jest.fn() }));
jest.mock("../context", () => ({ welcomeContext: jest.fn() }));
jest.mock("@/lib/prisma", () => ({ prisma: {
  user: { findUniqueOrThrow: jest.fn() },
  userVerifiedEmail: { findFirst: jest.fn() },
  agentEmailLog: { findFirst: jest.fn() },
} }));
jest.mock("@/lib/services/progression-clients", () => ({ resolveBusinessOwner: jest.fn() }));
jest.mock("@/lib/progression/flags", () => ({ progressionBusinessesEnabled: () => true }));
jest.mock("@/lib/supabase-storage", () => ({ getAgencyLogoUrl: () => undefined }));
jest.mock("@/lib/email/agent-signature-for-file", () => ({
  resolveAgentSignatureForFile: () => ({ html: "<p>Sam at Rose Lane</p>", text: "Sam at Rose Lane" }),
}));
jest.mock("@/lib/email/agency-sender", () => ({
  selfManagedSender: (_id: string, _to: string, display: string, _kind: string, logo: object) => ({
    ...logo, from: display + " <office@roselane.co.uk>", replyTo: "office@roselane.co.uk", canReply: true,
  }),
}));
jest.mock("@/lib/agency-email/templates", () => ({
  ...jest.requireActual("@/lib/agency-email/templates"),
  resolveClientChaseContent: () => undefined, resolveWeeklyUpdateContent: () => undefined,
}));
jest.mock("@/lib/email", () => ({
  sendEmail: jest.fn(),
  isSuppressed: (result: { suppressedBucket?: string }) => !!result.suppressedBucket,
  isNonDeliverableRecipient: (email: string) => email.endsWith(".invalid"),
}));
const mockSet = jest.fn();
const mockLimit = jest.fn();
jest.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => ({ set: mockSet }) } }));
jest.mock("@upstash/ratelimit", () => ({ Ratelimit: class {
  static slidingWindow() { return {}; }
  limit = mockLimit;
} }));

const env = process.env;
const email = "sam@roselane.co.uk";
const user = { id: "user", role: "director", name: "Sam Wells", email, agencyId: "firm",
  agency: { id: "firm", name: "Rose Lane Ltd" },
  agentPreferences: { welcomeSignupAddress: signupAddressKey("firm", email) },
};
const ctx = { kind: "agency", workspace: "firm", step: "choices", accountEmail: email };
function signedIn(account: object) {
  (getSession as jest.Mock).mockResolvedValue({ user: account });
  (requireSession as jest.Mock).mockResolvedValue({ user: account });
  (prisma.user.findUniqueOrThrow as jest.Mock).mockResolvedValue(account);
}
beforeEach(() => {
  jest.resetAllMocks();
  process.env = { ...env, EMAIL_SANDBOX_MODE: "false", DEV_EMAIL_REDIRECT: "",
    UNSUBSCRIBE_SECRET: randomBytes(32).toString("hex"),
    UPSTASH_REDIS_REST_URL: "mock", UPSTASH_REDIS_REST_TOKEN: "mock" };
  signedIn(user);
  (welcomeContext as jest.Mock).mockResolvedValue(ctx);
  (sendEmail as jest.Mock).mockResolvedValue([{ statusCode: 202 }]);
  mockSet.mockResolvedValue("OK");
  mockLimit.mockResolvedValue({ success: true });
});
afterEach(() => { process.env = env; });

test.each(examples)("a fresh director receives the rendered %s preview without a sender mailbox", async key => {
  const preview = await welcomePreview(key);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(preview.from).toContain("office@roselane.co.uk");
  expect(preview.html).not.toMatch(/href\s*=|<form|<script/i);
  expect(await welcomeTest(key)).toBeNull();
  expect(sendEmail).toHaveBeenCalledTimes(1);
  expect(sendEmail).toHaveBeenCalledWith({
    to: email, from: "Sam at Rose Lane <updates@thesalesprogressor.co.uk>",
    subject: "[Test] " + preview.subject, html: preview.html, text: expect.any(String),
  });
  expect(mockSet).toHaveBeenCalledWith("welcome:cooldown:user", "1", { nx: true, ex: 30 });
  expect(mockLimit).toHaveBeenCalledWith("user");
});

test("a progression owner has their own name and brand on the test", async () => {
  signedIn({ ...user, role: "sales_progressor", agency: null, agencyId: null,
    progressionBusiness: { id: "firm", name: "Orchard Progression", isTsp: false } });
  (resolveBusinessOwner as jest.Mock).mockResolvedValue({ businessId: "firm" });
  (welcomeContext as jest.Mock).mockResolvedValue({ ...ctx, kind: "owner", step: "intro" });
  expect(await welcomeTest("solicitor")).toBeNull();
  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({
    to: email, from: "Sam at Orchard Progression <updates@thesalesprogressor.co.uk>",
    html: expect.stringContaining("Orchard Progression"),
  }));
});

test("reviewing saved choices before leaving Welcome still allows a personal test", async () => {
  (welcomeContext as jest.Mock).mockResolvedValue({ ...ctx, step: "start" });
  expect(await welcomeTest("seller")).toBeNull();
  expect(sendEmail).toHaveBeenCalledTimes(1);
});

test("accounts created before the change can use the original welcome destination", async () => {
  signedIn({ ...user, agentPreferences: {} });
  (prisma.agentEmailLog.findFirst as jest.Mock).mockResolvedValueOnce({ toEmail: "else@else.co.uk" })
    .mockResolvedValueOnce({ toEmail: email });
  expect(await welcomeTest("buyer")).toMatch(/verify/i);
  expect(sendEmail).not.toHaveBeenCalled();
  expect(await welcomeTest("buyer")).toBeNull();
  expect(prisma.agentEmailLog.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { userId: user.id, kind: "welcome" }, orderBy: { sentAt: "asc" },
  }));
});

test("even a refreshed session cannot redirect a test via a profile edit", async () => {
  const changed = "someone@another.co.uk";
  signedIn({ ...user, email: changed });
  (welcomeContext as jest.Mock).mockResolvedValue({ ...ctx, accountEmail: changed });
  expect(await welcomeTest("buyer")).toMatch(/verify/i);
  expect(prisma.agentEmailLog.findFirst).not.toHaveBeenCalled();
  expect(sendEmail).not.toHaveBeenCalled();
  (prisma.userVerifiedEmail.findFirst as jest.Mock).mockResolvedValue({ id: "address" });
  expect(await welcomeTest("buyer")).toBeNull();
  expect(prisma.userVerifiedEmail.findFirst).toHaveBeenCalledWith(expect.objectContaining({
    where: { userId: user.id, email: changed, status: "verified", verifiedAt: { not: null } },
  }));
  expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: changed }));
});

test.each([{ kind: "linked" }, { step: "complete" }, { workspace: "other" }, { kind: "team" }])(
  "no sign-up exception outside the right setup screen %j", async change => {
    (welcomeContext as jest.Mock).mockResolvedValue({ ...ctx, ...change });
    expect(await welcomeTest("buyer")).toBeTruthy();
    expect(sendEmail).not.toHaveBeenCalled();
  },
);
test.each([{ id: "operator" }, { viewAsOperatorId: "admin" }, { email: "stale@another.co.uk" },
  { demoSandboxTransactionIds: ["demo"] }])("no delivery with a mismatched or acting session %j", async change => {
  (getSession as jest.Mock).mockResolvedValue({ user: { ...user, ...change } });
  expect(await welcomeTest("buyer")).toBeTruthy();
  expect(sendEmail).not.toHaveBeenCalled();
});

test("no editable recipient, invalid example, restricted role or placeholder address can send", async () => {
  expect(await welcomeTest("other" as never)).toBeTruthy();
  signedIn({ ...user, role: "negotiator" });
  expect(await welcomeTest("buyer")).toBeTruthy();
  signedIn({ ...user, email: "sample@sample.invalid" });
  expect(await welcomeTest("buyer")).toBeTruthy();
  expect(sendEmail).not.toHaveBeenCalled();
});

test("delivery stays off in a sandbox, on redirects or without limits", async () => {
  for (const change of [{ EMAIL_SANDBOX_MODE: "true" }, { DEV_EMAIL_REDIRECT: "test@local.invalid" },
    { UPSTASH_REDIS_REST_TOKEN: "" }]) {
    const prior = process.env;
    process.env = { ...prior, ...change };
    expect(await welcomeTest("buyer")).toMatch(/unavailable/);
    process.env = prior;
  }
  expect(sendEmail).not.toHaveBeenCalled();
});

test("a cooldown, hourly cap, suppression or failed send cannot report success", async () => {
  mockSet.mockResolvedValueOnce(null);
  expect(await welcomeTest("buyer")).toMatch(/30 seconds/);
  mockLimit.mockResolvedValueOnce({ success: false });
  expect(await welcomeTest("buyer")).toMatch(/five tests/);
  expect(sendEmail).not.toHaveBeenCalled();
  (sendEmail as jest.Mock).mockResolvedValueOnce({ suppressedBucket: "off" }).mockRejectedValueOnce(Error("offline"));
  expect(await welcomeTest("buyer")).toMatch(/couldn’t send/);
  expect(await welcomeTest("buyer")).toMatch(/couldn’t send/);
});
