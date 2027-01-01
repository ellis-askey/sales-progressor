/**
 * @jest-environment node
 *
 * Note privacy (Phase 6). Proves a progression-business private note
 * (businessOnly) is filtered OUT of the activity feed for an owning-agency
 * viewer (agencyId set) and kept IN for internal / business-member viewers
 * (agencyId null). Also proves the write mapping: businessOnly is never
 * client-visible. Zero-regression: the filter only applies businessOnly:false,
 * which is a no-op for every existing note.
 */
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));
jest.mock("@/lib/session", () => ({ requireSession: jest.fn(async()=>({user:{
  id:"assignee", name:"Staff", role:"sales_progressor", progressionBusinessId:"biz_sarah",
  progressionBusinessRole:"progressor", canViewAllFiles:false, agencyId:null,
}})) }));
jest.mock("@/lib/services/notifications", () => ({ notifyNoteReply:jest.fn(),notifyNoteMention:jest.fn() }));
jest.mock("@/lib/agent/push-events", () => ({ pushNoteReply:jest.fn(),pushNoteMention:jest.fn() }));
jest.mock("@/lib/analytics/posthog-server", () => ({ trackServerEvent:jest.fn() }));
jest.mock("@/lib/supabase-storage", () => ({ getSignedUrl:jest.fn() }));
jest.mock("@/lib/command/events/write", () => ({ recordEvent: jest.fn() }));
jest.mock("@/lib/services/push", () => ({
  pushToTransaction: jest.fn(async () => {}),
  pushToContact: jest.fn(async () => {}),
  pushToUser: jest.fn(async () => {}),
}));
jest.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
    user: { findFirst: jest.fn() },
    propertyTransaction: { findFirst: jest.fn(), update: jest.fn() },
    milestoneCompletion: { findMany: jest.fn(async () => []) },
    outboundMessage: { findMany: jest.fn(async () => []), findFirst: jest.fn(async () => null), create: jest.fn(async (a: any) => ({ id: "m1", ...a.data })) },
    portalMessage: { findMany: jest.fn(async () => []) },
  },
}));

import { getActivityTimeline, getLatestVisibleNote, createCommunicationRecord } from "@/lib/services/comms";
import { prisma } from "@/lib/prisma";
import type { AccessScope } from "@/lib/security/access-scope";

const p = prisma as any;

const txRow = {
  id: "tx1",
  propertyAddress: "1 Test Street, BS1 4PN",
  activeBuyerRoundId: null,
  activeBuyerRound: null,
  agency: { name: "eXp" },
  contacts: [],
  vendorSolicitorContact: null,
  purchaserSolicitorContact: null,
};

beforeAll(() => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterAll(() => {
  (console.warn as jest.Mock).mockRestore();
  (console.error as jest.Mock).mockRestore();
});

beforeEach(() => {
  jest.clearAllMocks();
  p.propertyTransaction.findFirst.mockResolvedValue(txRow);
  p.$transaction.mockImplementation((fn: (db: unknown) => unknown) => fn(p));
  p.user.findFirst.mockResolvedValue({ progressionBusinessRole: "owner", canViewAllFiles: true });
});

describe("getActivityTimeline private-note filter", () => {
  it("hides businessOnly notes from an owning-agency viewer (agencyId set)", async () => {
    await getActivityTimeline("tx1", "ag_donna");
    const where = p.outboundMessage.findMany.mock.calls[0][0].where;
    expect(where.businessOnly).toBe(false);
  });

  it("keeps businessOnly notes for an internal / business-member viewer (agencyId null)", async () => {
    await getActivityTimeline("tx1", null);
    const where = p.outboundMessage.findMany.mock.calls[0][0].where;
    expect(where.businessOnly).toBeUndefined();
  });
});

// The file-preview's focused latest-note read. Same visibility rules as the feed
// (shared via visibleCommsWhere), narrowed to the newest human internal_note.
describe("getLatestVisibleNote (file-preview focused read)", () => {
  const noteRow = {
    content: "A human note",
    createdAt: new Date("2026-11-10T10:00:00Z"),
    subject: null,
    senderLabel: null,
    createdBy: { name: "Laura" },
  };

  beforeEach(() => {
    p.outboundMessage.findFirst.mockResolvedValue(noteRow);
  });

  it("hides businessOnly notes from an owning-agency viewer (agencyId set)", async () => {
    await getLatestVisibleNote("tx1", "ag_donna");
    const where = p.outboundMessage.findFirst.mock.calls[0][0].where;
    expect(where.businessOnly).toBe(false);
    expect(where.type).toBe("internal_note");
    expect(where.isAutomated).toBe(false);
  });

  it("keeps businessOnly notes for an internal / business-member viewer (agencyId null)", async () => {
    await getLatestVisibleNote("tx1", null);
    const where = p.outboundMessage.findFirst.mock.calls[0][0].where;
    expect(where.businessOnly).toBeUndefined();
  });

  it("uses the SAME visibility gating as the activity feed (single source of truth)", async () => {
    await getActivityTimeline("tx1", "ag_donna");
    const feedWhere = p.outboundMessage.findMany.mock.calls[0][0].where;
    await getLatestVisibleNote("tx1", "ag_donna");
    const noteWhere = p.outboundMessage.findFirst.mock.calls[0][0].where;
    // The focused read only ADDS the note-specific narrowing; strip it and the
    // remaining shared clause must be byte-identical to the feed's.
    const { type, isAutomated, content, ...sharedPart } = noteWhere;
    expect(type).toBe("internal_note");
    expect(isAutomated).toBe(false);
    // Note-specific narrowing: portal-view log rows ("… viewed their client
    // portal") are excluded from the preview's latest note.
    expect(content).toEqual({ not: { contains: "viewed their client portal" } });
    expect(sharedPart).toEqual(feedWhere);
  });

  it("fail-closes on cross-agency: returns null and never queries the note when the tx isn't visible", async () => {
    p.propertyTransaction.findFirst.mockResolvedValueOnce(null);
    const res = await getLatestVisibleNote("tx1", "ag_other");
    expect(res).toBeNull();
    expect(p.outboundMessage.findFirst).not.toHaveBeenCalled();
  });

  it("selects the latest note (orderBy createdAt desc) and shapes it", async () => {
    const res = await getLatestVisibleNote("tx1", "ag_donna");
    expect(p.outboundMessage.findFirst.mock.calls[0][0].orderBy).toEqual({ createdAt: "desc" });
    expect(res).toEqual({ body: "A human note", author: "Laura", at: noteRow.createdAt, isSetup: false });
  });

  it("prefers senderLabel (a solicitor-left note) as the author", async () => {
    p.outboundMessage.findFirst.mockResolvedValueOnce({ ...noteRow, senderLabel: "Smith & Co" });
    const res = await getLatestVisibleNote("tx1", "ag_donna");
    expect(res?.author).toBe("Smith & Co");
  });

  it("returns null when there is no visible note", async () => {
    p.outboundMessage.findFirst.mockResolvedValueOnce(null);
    const res = await getLatestVisibleNote("tx1", "ag_donna");
    expect(res).toBeNull();
  });
});

describe("createCommunicationRecord businessOnly write mapping", () => {
  const scope: AccessScope = { kind: "business", businessId: "biz_sarah" };
  const base = {
    transactionId: "tx1",
    type: "internal_note" as const,
    contactIds: [],
    content: "private note",
    createdById: "u_sarah",
    scope,
  };

  it("writes businessOnly=true when requested (and not client-visible)", async () => {
    await createCommunicationRecord({ ...base, businessOnly: true });
    const data = p.outboundMessage.create.mock.calls[0][0].data;
    expect(data.businessOnly).toBe(true);
    expect(data.visibleToClient).toBe(false);
  });

  it("refuses conflicting private and client-facing choices without saving either", async () => {
    await expect(createCommunicationRecord({ ...base, businessOnly: true, visibleToClient: true })).rejects.toThrow();
    expect(p.outboundMessage.create).not.toHaveBeenCalled();
  });

  it("preserves the private choice even when access is by assignment", async () => {
    const scope: AccessScope = {kind:"assigned",userId:base.createdById,businessId:"biz_sarah"};
    p.user.findFirst.mockResolvedValue({progressionBusinessRole:"progressor",canViewAllFiles:false});
    await createCommunicationRecord({...base,scope,businessOnly:true});
    expect(p.outboundMessage.create.mock.calls[0][0].data).toMatchObject({businessOnly:true,visibleToClient:false});
    expect(p.propertyTransaction.findFirst.mock.calls[1][0].where.AND[0]).toMatchObject({
      id:base.transactionId,assignedUserId:base.createdById,progressionBusinessId:scope.businessId,
    });
  });

  it("a former team member cannot keep using an old grant", async () => {
    p.user.findFirst.mockResolvedValue(null);
    await expect(createCommunicationRecord({...base,businessOnly:true})).rejects.toThrow();
    expect(p.outboundMessage.create).not.toHaveBeenCalled();
  });

  it("defaults businessOnly=false", async () => {
    await createCommunicationRecord({ ...base });
    const data = p.outboundMessage.create.mock.calls[0][0].data;
    expect(data.businessOnly).toBe(false);
  });

  it("rejects a private save from an agency rather than creating a shared note", async () => {
    const agencyScope: AccessScope = { kind: "agency", agencyIds: ["ag_donna"] };
    await expect(createCommunicationRecord({ ...base, scope: agencyScope, businessOnly: true })).rejects.toThrow();
    expect(p.outboundMessage.create).not.toHaveBeenCalled();
  });
});

describe("Private reply alerts from TSP", () => {
  it("keeps an outside author and mentions out of both the bell and device deliveries", async () => {
    const { replyToNoteAction } = await import("@/app/actions/comms");
    const { notifyNoteReply, notifyNoteMention } = await import("@/lib/services/notifications");
    const { pushNoteReply, pushNoteMention } = await import("@/lib/agent/push-events");
    p.user.findFirst.mockImplementation(async (query: any) => {
      const {where} = query;
      if (where.progressionBusinessId !== "biz_sarah" || where.deactivatedAt !== null || where.agencyId !== null) return null;
      if (where.id === "assignee") return { progressionBusinessRole:"progressor", canViewAllFiles:false };
      if (where.id === "owner") return { progressionBusinessRole:"owner", canViewAllFiles:true };
      return null;
    });
    p.outboundMessage.findFirst.mockResolvedValue({id:"root",type:"internal_note",businessOnly:true,
      parentNoteId:null,createdById:"former",content:"Private discussion"});
    p.outboundMessage.create.mockImplementation(async ({data}: any)=>({
      ...data,id:"child",createdAt:new Date(),createdBy:{name:"Staff",image:null},
    }));
    await replyToNoteAction({transactionId:"tx1",parentNoteId:"root",content:"For my team only",
      notify:true,mentionedUserIds:["owner","outsider","assignee","owner"]});
    await new Promise<void>(resolve=>setImmediate(resolve));
    expect(p.outboundMessage.create.mock.calls[0][0].data).toMatchObject({businessOnly:true,visibleToClient:false});
    expect(notifyNoteReply).not.toHaveBeenCalled();
    expect(pushNoteReply).not.toHaveBeenCalled();
    for(const action of [notifyNoteMention,pushNoteMention]){
      expect(action).toHaveBeenCalledTimes(1);
      expect(action).toHaveBeenCalledWith(expect.objectContaining({userId:"owner",transactionId:"tx1"}));
    }
  });
});
