/**
 * Business OS Batch 7B — Support messenger (M4): attachments, classification,
 * feedback + incident integration, office hours.
 *
 * DB-free. The Prisma client module and the Supabase storage module are
 * mocked wholesale (same pattern as batch5-support-m2.test.ts), so every
 * tenancy/ownership rule runs against in-memory fakes. Static source guards
 * prove the structural properties straight from the committed source: the
 * attachment routes derive everything from the session, no new nav section
 * exists, the existing feedback entry point is untouched, and the push/draft
 * seams still ride every customer message.
 */
import * as fs from "fs";
import * as path from "path";

jest.mock("@/lib/prisma", () => ({
  prisma: {
    supportConversation: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    supportMessage: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      groupBy: jest.fn(),
      count: jest.fn(),
    },
    supportReadState: {
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    supportAttachment: {
      findUnique: jest.fn(),
    },
    feedbackSubmission: {
      create: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
  },
}));

jest.mock("@/lib/supabase-storage", () => ({
  createDocumentUploadUrl: jest.fn(),
  getSignedUrl: jest.fn(),
  storageObjectExists: jest.fn(),
}));

import { prisma } from "@/lib/prisma";
import {
  createDocumentUploadUrl,
  getSignedUrl,
  storageObjectExists,
} from "@/lib/supabase-storage";
import {
  startConversation,
  sendMessage,
  resolveConversation,
  setConversationKind,
  recordSuggestionFeedback,
  linkExceptionToConversation,
  unlinkExceptionFromConversation,
  linkFeedbackToConversation,
  normalizeSupportKind,
  type SupportActor,
} from "@/lib/services/support/service";
import {
  validateSupportAttachmentFile,
  validateSupportAttachmentsForActor,
  supportStoragePrefix,
  MAX_SUPPORT_ATTACHMENTS,
} from "@/lib/services/support/attachment-rules";
import {
  getSupportAttachmentForActor,
  mintSupportAttachmentUploadUrl,
  buildSupportAttachmentPath,
} from "@/lib/services/support/attachments";
import { isWithinSupportHours, OUT_OF_HOURS_MESSAGE } from "@/lib/services/support/office-hours";

const mocked = prisma as unknown as {
  supportConversation: {
    findMany: jest.Mock;
    findUnique: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
  };
  supportMessage: {
    create: jest.Mock;
    findUnique: jest.Mock;
    findFirst: jest.Mock;
    findMany: jest.Mock;
    groupBy: jest.Mock;
    count: jest.Mock;
  };
  supportReadState: { findMany: jest.Mock; upsert: jest.Mock };
  supportAttachment: { findUnique: jest.Mock };
  feedbackSubmission: { create: jest.Mock; findUnique: jest.Mock; findMany: jest.Mock };
};
const mockedStorage = {
  createDocumentUploadUrl: createDocumentUploadUrl as jest.Mock,
  getSignedUrl: getSignedUrl as jest.Mock,
  storageObjectExists: storageObjectExists as jest.Mock,
};

const AGENCY_A_ACTOR: SupportActor = {
  userId: "user_a",
  agencyId: "agency_A",
  businessId: null,
  isSuperadmin: false,
};
const AGENCY_B_ACTOR: SupportActor = {
  userId: "user_b",
  agencyId: "agency_B",
  businessId: null,
  isSuperadmin: false,
};
const TSP_ACTOR: SupportActor = {
  userId: "ellis",
  agencyId: null,
  businessId: null,
  isSuperadmin: true,
};

function pngAttachment(storagePath = "support/agency-agency_A/1-x.png") {
  return { fileName: "screen.png", mimeType: "image/png", sizeBytes: 50_000, storagePath };
}

beforeEach(() => {
  jest.clearAllMocks();
  mocked.supportReadState.findMany.mockResolvedValue([]);
  mocked.supportMessage.groupBy.mockResolvedValue([]);
  mocked.supportMessage.count.mockResolvedValue(0);
  mockedStorage.getSignedUrl.mockResolvedValue("https://signed.example/obj?token=t");
  mockedStorage.storageObjectExists.mockResolvedValue(true);
  mockedStorage.createDocumentUploadUrl.mockResolvedValue({
    uploadUrl: "https://upload.example/signed",
    path: "p",
  });
});

// ── Tenancy: attachment access ────────────────────────────────────────────────

describe("attachment access re-verifies conversation membership per request", () => {
  function attachmentFixture(agencyId = "agency_A") {
    return {
      id: "att_1",
      fileName: "screen.png",
      mimeType: "image/png",
      storagePath: `support/agency-${agencyId}/1-x.png`,
      message: { conversation: { agencyId, businessId: null } },
    };
  }

  it("refuses an actor from another org (null — no cross-tenant existence oracle)", async () => {
    mocked.supportAttachment.findUnique.mockResolvedValue(attachmentFixture("agency_A"));
    const access = await getSupportAttachmentForActor(AGENCY_B_ACTOR, "att_1");
    expect(access).toBeNull();
    // No signed URL is ever minted for a refused request.
    expect(mockedStorage.getSignedUrl).not.toHaveBeenCalled();
  });

  it("serves the owning org and the superadmin via a fresh short-lived signed URL", async () => {
    mocked.supportAttachment.findUnique.mockResolvedValue(attachmentFixture("agency_A"));
    const owner = await getSupportAttachmentForActor(AGENCY_A_ACTOR, "att_1");
    expect(owner).toEqual({
      url: "https://signed.example/obj?token=t",
      fileName: "screen.png",
      mimeType: "image/png",
    });
    const admin = await getSupportAttachmentForActor(TSP_ACTOR, "att_1");
    expect(admin).not.toBeNull();
    // Signed per request, with the short TTL (never a public/stored URL).
    expect(mockedStorage.getSignedUrl).toHaveBeenCalledWith(
      "support/agency-agency_A/1-x.png",
      120,
    );
  });

  it("missing attachment is the same null as a foreign one", async () => {
    mocked.supportAttachment.findUnique.mockResolvedValue(null);
    expect(await getSupportAttachmentForActor(AGENCY_A_ACTOR, "nope")).toBeNull();
  });

  it("a token-less request is refused at the route (session required, 401)", () => {
    const route = read("app/api/support/attachments/[attachmentId]/route.ts");
    expect(route).toMatch(/getServerSession\(authOptions\)/);
    expect(route).toMatch(/if \(!session\?\.user\?\.id\) return NextResponse\.json\(\{ error: "Unauthorised" \}, \{ status: 401 \}\)/);
    expect(route).toMatch(/getSupportAttachmentForActor\(actor/);
    // Never a public bucket URL.
    expect(route).not.toContain("object/public");
  });
});

describe("message sends refuse cross-tenant storage paths (prefix rule)", () => {
  it("an attachment under another org's prefix is rejected", () => {
    const rejection = validateSupportAttachmentsForActor(AGENCY_B_ACTOR, [
      pngAttachment("support/agency-agency_A/1-x.png"),
    ]);
    expect(rejection).toBe("That attachment isn't available.");
  });

  it("path traversal is rejected even under the right prefix", () => {
    const rejection = validateSupportAttachmentsForActor(AGENCY_A_ACTOR, [
      pngAttachment("support/agency-agency_A/../agency-agency_B/1-x.png"),
    ]);
    expect(rejection).toBe("That attachment isn't available.");
  });

  it("the sender's own prefix passes", () => {
    expect(validateSupportAttachmentsForActor(AGENCY_A_ACTOR, [pngAttachment()])).toBeNull();
  });

  it("sendMessage throws before any DB write on a foreign path", async () => {
    await expect(
      sendMessage(AGENCY_B_ACTOR, {
        conversationId: "c1",
        body: "hi",
        attachments: [pngAttachment("support/agency-agency_A/1-x.png")],
      }),
    ).rejects.toThrow("That attachment isn't available.");
    expect(mocked.supportMessage.create).not.toHaveBeenCalled();
  });

  it("upload paths are minted under the SESSION actor's own prefix only", () => {
    expect(supportStoragePrefix(AGENCY_A_ACTOR)).toBe("support/agency-agency_A/");
    expect(supportStoragePrefix(TSP_ACTOR)).toBe("support/tsp/");
    expect(buildSupportAttachmentPath(AGENCY_A_ACTOR, "a.png").startsWith("support/agency-agency_A/")).toBe(true);
    // No org and no superadmin powers → no prefix at all (fail closed).
    expect(() =>
      supportStoragePrefix({ agencyId: null, businessId: null, isSuperadmin: false }),
    ).toThrow();
  });
});

// ── Size/type validation (the reused document-upload rules) ──────────────────

describe("attachment validation — the transaction-documents limits, reused", () => {
  it("rejects an oversized file (over 25 MB)", () => {
    const rejection = validateSupportAttachmentFile({
      fileName: "big.pdf",
      mimeType: "application/pdf",
      sizeBytes: 26 * 1024 * 1024,
    });
    expect(rejection).toMatch(/under 25 MB/);
  });

  it("rejects disallowed types (html, svg, executables)", () => {
    for (const mimeType of ["text/html", "image/svg+xml", "application/x-msdownload"]) {
      expect(
        validateSupportAttachmentFile({ fileName: "f", mimeType, sizeBytes: 100 }),
      ).toMatch(/isn't supported/);
    }
  });

  it("accepts a small png and caps the count at the house maximum", () => {
    expect(
      validateSupportAttachmentFile({ fileName: "s.png", mimeType: "image/png", sizeBytes: 1000 }),
    ).toBeNull();
    const four = Array.from({ length: MAX_SUPPORT_ATTACHMENTS + 1 }, () => pngAttachment());
    expect(validateSupportAttachmentsForActor(AGENCY_A_ACTOR, four)).toMatch(/up to 3 files/);
  });

  it("the mint seam validates BEFORE creating any upload URL", async () => {
    const result = await mintSupportAttachmentUploadUrl(AGENCY_A_ACTOR, {
      fileName: "nope.html",
      mimeType: "text/html",
      sizeBytes: 100,
    });
    expect(result).toEqual({ error: expect.stringMatching(/isn't supported/) });
    expect(mockedStorage.createDocumentUploadUrl).not.toHaveBeenCalled();
  });
});

// ── Kind classification ───────────────────────────────────────────────────────

describe("kind classification persists and filters", () => {
  it("startConversation persists the chosen kind", async () => {
    mocked.supportConversation.create.mockResolvedValue({ id: "c_new" });
    mocked.supportConversation.findUnique.mockResolvedValue({
      id: "c_new",
      agencyId: "agency_A",
      businessId: null,
      openedById: "user_a",
      subject: null,
      kind: "bug",
      status: "waiting_tsp",
      lastMessageAt: new Date(),
      lastPreview: "x",
      resolvedAt: null,
      createdAt: new Date(),
      linkedFeedbackIds: [],
      linkedExceptionIds: [],
      messages: [],
    });
    await startConversation(AGENCY_A_ACTOR, { body: "it broke", kind: "bug" });
    expect(mocked.supportConversation.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ kind: "bug" }) }),
    );
  });

  it("an unknown kind normalises to question (never trusted raw)", () => {
    expect(normalizeSupportKind("bug")).toBe("bug");
    expect(normalizeSupportKind("suggestion")).toBe("suggestion");
    expect(normalizeSupportKind("DROP TABLE")).toBe("question");
    expect(normalizeSupportKind(null)).toBe("question");
  });

  it("admin reclassification is superadmin-only and validates the kind", async () => {
    await expect(setConversationKind(AGENCY_A_ACTOR, "c1", "bug")).rejects.toThrow(
      "Only TSP can change the conversation kind",
    );
    await expect(setConversationKind(TSP_ACTOR, "c1", "nonsense")).rejects.toThrow(
      "Unknown conversation kind",
    );
    mocked.supportConversation.findUnique.mockResolvedValue({ id: "c1" });
    await setConversationKind(TSP_ACTOR, "c1", "suggestion");
    expect(mocked.supportConversation.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { kind: "suggestion" },
    });
  });

  it("the inbox filter is a view over the one inbox (no new nav/queue)", () => {
    const workspace = read("components/command/support/SupportWorkspace.tsx");
    expect(workspace).toMatch(/inbox\.filter\(\(r\) => r\.kind === kindFilter\)/);
    for (const label of ["All", "Questions", "Bugs", "Suggestions"]) {
      expect(workspace).toContain(`"${label}"`);
    }
  });
});

// ── Suggestion → Feedback row ─────────────────────────────────────────────────

describe("suggestion conversations land in the one feedback stream", () => {
  function suggestionConvo(kind = "suggestion") {
    return { id: "c_sug", agencyId: "agency_A", businessId: null, kind };
  }

  it("creates a FeedbackSubmission matching the /api/feedback shape and links it", async () => {
    mocked.supportConversation.findUnique.mockResolvedValue(suggestionConvo());
    mocked.feedbackSubmission.create.mockResolvedValue({ id: "fb_1" });
    const id = await recordSuggestionFeedback(AGENCY_A_ACTOR, "c_sug", {
      body: "Make chasing configurable",
      userEmail: "alex@hartwell.co.uk",
      userRole: "director",
    });
    expect(id).toBe("fb_1");
    expect(mocked.feedbackSubmission.create).toHaveBeenCalledWith({
      data: {
        category: "suggestion",
        userId: "user_a",
        userRole: "director",
        userEmail: "alex@hartwell.co.uk",
        agencyId: "agency_A",
        field1: "Make chasing configurable",
        url: "/agent/support",
      },
    });
    expect(mocked.supportConversation.update).toHaveBeenCalledWith({
      where: { id: "c_sug" },
      data: { linkedFeedbackIds: { push: "fb_1" } },
    });
  });

  it("non-suggestion kinds and cross-tenant actors create nothing", async () => {
    mocked.supportConversation.findUnique.mockResolvedValue(suggestionConvo("question"));
    expect(
      await recordSuggestionFeedback(AGENCY_A_ACTOR, "c_sug", {
        body: "x",
        userEmail: null,
        userRole: null,
      }),
    ).toBeNull();
    mocked.supportConversation.findUnique.mockResolvedValue(suggestionConvo());
    expect(
      await recordSuggestionFeedback(AGENCY_B_ACTOR, "c_sug", {
        body: "x",
        userEmail: null,
        userRole: null,
      }),
    ).toBeNull();
    expect(mocked.feedbackSubmission.create).not.toHaveBeenCalled();
  });

  it("linking existing feedback refuses another org's feedback", async () => {
    mocked.supportConversation.findUnique.mockResolvedValue({
      id: "c1",
      agencyId: "agency_A",
      businessId: null,
      linkedFeedbackIds: [],
    });
    mocked.feedbackSubmission.findUnique.mockResolvedValue({
      id: "fb_other",
      agencyId: "agency_B",
      user: { progressionBusinessId: null },
    });
    await expect(linkFeedbackToConversation(TSP_ACTOR, "c1", "fb_other")).rejects.toThrow(
      "That feedback belongs to a different account",
    );
    expect(mocked.supportConversation.update).not.toHaveBeenCalled();
  });
});

// ── Incident linking: arrays only, separate ownership ─────────────────────────

describe("incident link/unlink touches only the Support tables", () => {
  it("link appends the id and writes a system note — nothing else", async () => {
    mocked.supportConversation.findUnique.mockResolvedValue({
      id: "c1",
      linkedExceptionIds: [],
    });
    await linkExceptionToConversation(TSP_ACTOR, "c1", "cron:chase:failed");
    expect(mocked.supportConversation.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { linkedExceptionIds: { push: "cron:chase:failed" } },
    });
    expect(mocked.supportMessage.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        senderKind: "system",
        body: "Linked incident cron:chase:failed",
      }),
    });
    // ONLY Support tables are written: no feedback writes, nothing else.
    expect(mocked.feedbackSubmission.create).not.toHaveBeenCalled();
    expect(mocked.feedbackSubmission.findMany).not.toHaveBeenCalled();
  });

  it("unlink filters the array; customers can never link", async () => {
    mocked.supportConversation.findUnique.mockResolvedValue({
      id: "c1",
      linkedExceptionIds: ["cron:chase:failed", "sentry:TSP-9"],
    });
    await unlinkExceptionFromConversation(TSP_ACTOR, "c1", "cron:chase:failed");
    expect(mocked.supportConversation.update).toHaveBeenCalledWith({
      where: { id: "c1" },
      data: { linkedExceptionIds: { set: ["sentry:TSP-9"] } },
    });
    await expect(
      linkExceptionToConversation(AGENCY_A_ACTOR, "c1", "cron:chase:failed"),
    ).rejects.toThrow("Only TSP can link an incident");
  });

  it("system notes never reach the customer view", () => {
    const service = read("lib/services/support/service.ts");
    expect(service).toMatch(/side === "customer" \? convo\.messages\.filter\(\(m\) => m\.senderKind !== "system"\)/);
  });
});

describe("resolving a conversation NEVER touches an incident or feedback", () => {
  it("resolveConversation writes only SupportConversation", async () => {
    mocked.supportConversation.findUnique.mockResolvedValue({ id: "c1" });
    await resolveConversation(TSP_ACTOR, "c1");
    expect(mocked.supportConversation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "resolved" }),
      }),
    );
    // Nothing outside the Support tables was written.
    expect(mocked.feedbackSubmission.create).not.toHaveBeenCalled();
    expect(mocked.supportMessage.create).not.toHaveBeenCalled();
  });

  it("the resolve ACTION contains no exception/feedback mutation (static)", () => {
    const actions = read("app/actions/support-admin.ts");
    const resolveBody = actions.slice(
      actions.indexOf("export async function resolveSupportConversationAction"),
      actions.indexOf("export async function reopenSupportConversationAction"),
    );
    expect(resolveBody).toMatch(/resolveConversation\(actor, conversationId\)/);
    expect(resolveBody).not.toMatch(/feedback/i);
    expect(resolveBody).not.toMatch(/exception/i);
    expect(resolveBody).not.toMatch(/sentry/i);
  });
});

// ── Office hours (Europe/London, bank-holiday aware) ──────────────────────────

describe("isWithinSupportHours — Mon–Fri 09:00–17:30 Europe/London", () => {
  it("Friday 17:29 London is in; 17:31 (and 17:30) are out", () => {
    // 2026-12-12 is a Saturday, so Friday is 2026-12-11 (GMT: London = UTC).
    expect(isWithinSupportHours(new Date("2026-12-11T17:29:00Z"))).toBe(true);
    expect(isWithinSupportHours(new Date("2026-12-11T17:30:00Z"))).toBe(false);
    expect(isWithinSupportHours(new Date("2026-12-11T17:31:00Z"))).toBe(false);
  });

  it("the morning boundary: 08:59 out, 09:00 in", () => {
    expect(isWithinSupportHours(new Date("2026-12-11T08:59:00Z"))).toBe(false);
    expect(isWithinSupportHours(new Date("2026-12-11T09:00:00Z"))).toBe(true);
  });

  it("weekends are out", () => {
    expect(isWithinSupportHours(new Date("2026-12-12T11:00:00Z"))).toBe(false); // Saturday
    expect(isWithinSupportHours(new Date("2026-12-13T11:00:00Z"))).toBe(false); // Sunday
  });

  it("BST is handled on London wall-clock, not UTC", () => {
    // Friday 2026-06-19: 16:29 UTC = 17:29 London (in), 16:31 UTC = 17:31 (out).
    expect(isWithinSupportHours(new Date("2026-06-19T16:29:00Z"))).toBe(true);
    expect(isWithinSupportHours(new Date("2026-06-19T16:31:00Z"))).toBe(false);
  });

  it("bank holidays and closure windows are out even midweek", () => {
    // Early May bank holiday 2027 (Monday) and the Christmas 2026 closure.
    expect(isWithinSupportHours(new Date("2027-05-03T10:00:00Z"))).toBe(false);
    expect(isWithinSupportHours(new Date("2026-12-23T10:00:00Z"))).toBe(false);
  });

  it("the line is honest: no SLA promise, no exclamation mark", () => {
    expect(OUT_OF_HOURS_MESSAGE).toBe(
      "We're away right now. We'll reply when we're back, usually the next working day.",
    );
    expect(OUT_OF_HOURS_MESSAGE).not.toContain("!");
  });
});

// ── Static source guards ──────────────────────────────────────────────────────

const ROOT = path.join(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

describe("no new navigation section (workspace-nav untouched by M4)", () => {
  it("the CC nav has exactly the one M1 Support entry", () => {
    const nav = read("components/command/workspace-nav.ts");
    expect(nav.match(/\/command\/support/g)?.length ?? 0).toBe(1);
    // The derived views live INSIDE the workspace as a filter, not in nav.
    expect(nav).not.toMatch(/bug|suggestion/i);
  });
});

describe("existing feedback entry points untouched", () => {
  it("FeedbackWidget still posts to /api/feedback and knows nothing of support", () => {
    const widget = read("components/feedback/FeedbackWidget.tsx");
    expect(widget).toContain('fetch("/api/feedback"');
    expect(widget).not.toMatch(/actions\/support/);
    expect(widget).not.toMatch(/SupportConversation/);
  });

  it("the /api/feedback route still creates FeedbackSubmission rows itself", () => {
    const route = read("app/api/feedback/route.ts");
    expect(route).toMatch(/prisma\.feedbackSubmission\.create/);
  });
});

describe("push + draft seams still ride every customer message (M2/M3 compat)", () => {
  it("both customer send paths dispatch push and invalidate the draft", () => {
    const actions = read("app/actions/support.ts");
    expect(actions.match(/dispatchSupportPushSafe\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    expect(actions.match(/invalidateSupportDraft\(/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    // Attachments ride the SAME message create — the seams key on the message
    // id, so an attachment-bearing send pushes and invalidates identically.
    expect(actions).toMatch(/attachments: input\.attachments \?\? \[\]/);
  });
});

describe("upload-url route — session-derived tenancy, no client paths", () => {
  it("derives the actor from the session and never reads a client storagePath", () => {
    const route = read("app/api/support/attachments/upload-url/route.ts");
    expect(route).toMatch(/getServerSession\(authOptions\)/);
    expect(route).toMatch(/status: 401/);
    expect(route).toMatch(/mintSupportAttachmentUploadUrl\(actor/);
    expect(route).not.toMatch(/body\.storagePath/);
    // Honest failure when storage is unconfigured.
    expect(route).toContain("We couldn't start the upload. Please try again.");
  });
});

describe("schema honesty — no scanStatus without a scanning pipeline", () => {
  it("the M4 migration records the shape actually built", () => {
    const sql = read("prisma/migrations/20261213230000_support_messenger_m4/migration.sql");
    expect(sql).toContain('CREATE TABLE "SupportAttachment"');
    expect(sql).toContain('ADD COLUMN "kind" TEXT NOT NULL DEFAULT \'question\'');
    // No scanStatus COLUMN (the header comment explains the omission).
    expect(sql).not.toMatch(/"scanStatus"/);
  });
});
