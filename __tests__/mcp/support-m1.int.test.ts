/**
 * @jest-environment node
 *
 * Business OS Batch 4C — Support messenger (M1): isolated-DB integration test.
 * Runs ONLY via the isolated embedded-postgres runner:
 *   npm run mcp:confirm-jest -- "__tests__/mcp/support-m1.int.test.ts"
 * (The runner boots a disposable postgres on 127.0.0.1:546x, pushes the full
 * schema and seeds fixtures; the guard below refuses any other database.)
 *
 * Proves the doc 07 §13 M1 acceptance list against real rows:
 * start+send+read happy path · tenant isolation (agency A can never read or
 * write agency B's conversations; business members bounded to their business)
 * · no-org actor refused · duplicate clientMsgId idempotent · message ordering
 * · unread counts across sides · resolve→reopen transitions · superadmin reads
 * all + replies · the transaction Conversation table is untouched throughout.
 */
import { prisma } from "@/lib/prisma";
import {
  listMyConversations,
  getConversation,
  startConversation,
  sendMessage,
  markRead,
  resolveConversation,
  reopenConversation,
  unreadCountFor,
  type SupportActor,
} from "@/lib/services/support/service";

const TAG = "SUPPORTM1-";
jest.setTimeout(120_000);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

let agencyAId: string;
let agencyBId: string;
let businessId: string;
let userA: string;
let userB: string;
let userBiz: string;
let superUser: string;

let actorA: SupportActor;
let actorB: SupportActor;
let actorBiz: SupportActor;
let actorNoOrg: SupportActor;
let actorSuper: SupportActor;

let txConversationCountBefore: number;

async function cleanup() {
  const users = await prisma.user.findMany({
    where: { email: { startsWith: "supportm1-" } },
    select: { id: true },
  });
  const userIds = users.map((u) => u.id);
  if (userIds.length) {
    // Conversation cascades delete messages + read states.
    await prisma.supportConversation.deleteMany({ where: { openedById: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  }
  await prisma.progressionBusiness.deleteMany({ where: { name: { startsWith: TAG } } });
  await prisma.agency.deleteMany({ where: { name: { startsWith: TAG } } });
}

beforeAll(async () => {
  // Hard guard: isolated runner only. Never a shared database.
  expect(process.env.DATABASE_URL ?? "").toMatch(/127\.0\.0\.1:546\d/);
  await cleanup();

  // Two agencies: reuse the seeded fixtures where present, create the rest.
  const agencies = await prisma.agency.findMany({ select: { id: true }, take: 2 });
  agencyAId =
    agencies[0]?.id ?? (await prisma.agency.create({ data: { name: TAG + "agency-a" }, select: { id: true } })).id;
  agencyBId =
    agencies[1]?.id ?? (await prisma.agency.create({ data: { name: TAG + "agency-b" }, select: { id: true } })).id;

  businessId = (
    await prisma.progressionBusiness.create({ data: { name: TAG + "progression-biz" }, select: { id: true } })
  ).id;

  const mkUser = (email: string, data: Record<string, unknown>) =>
    prisma.user
      .create({ data: { name: TAG + email, email: `supportm1-${email}@example.com`, ...data }, select: { id: true } })
      .then((u) => u.id);

  userA = await mkUser("director-a", { role: "director", agencyId: agencyAId });
  userB = await mkUser("director-b", { role: "director", agencyId: agencyBId });
  userBiz = await mkUser("biz-member", { role: "sales_progressor", progressionBusinessId: businessId });
  superUser = await mkUser("superadmin", { role: "superadmin" });

  actorA = { userId: userA, agencyId: agencyAId, businessId: null, isSuperadmin: false };
  actorB = { userId: userB, agencyId: agencyBId, businessId: null, isSuperadmin: false };
  actorBiz = { userId: userBiz, agencyId: null, businessId, isSuperadmin: false };
  actorNoOrg = { userId: userA, agencyId: null, businessId: null, isSuperadmin: false };
  actorSuper = { userId: superUser, agencyId: null, businessId: null, isSuperadmin: true };

  // Regression sentinel: the transaction-messaging Conversation table must be
  // completely untouched by everything this suite does.
  txConversationCountBefore = await prisma.conversation.count();
});

afterAll(async () => {
  // The sentinel: support messaging never wrote to transaction messaging.
  const txConversationCountAfter = await prisma.conversation.count();
  expect(txConversationCountAfter).toBe(txConversationCountBefore);
  await cleanup();
  await prisma.$disconnect();
});

let convoAId: string;
let convoBizId: string;

describe("happy path: start → send → read", () => {
  it("a customer starts a conversation scoped to THEIR agency, from the session actor", async () => {
    const detail = await startConversation(actorA, {
      subject: "Chase emails question",
      body: "How do I pause chase emails on one file?",
      clientMsgId: "start-a-1",
    });
    convoAId = detail.id;
    expect(detail.agencyId).toBe(agencyAId);
    expect(detail.businessId).toBeNull();
    expect(detail.openedById).toBe(userA);
    expect(detail.status).toBe("waiting_tsp");
    expect(detail.messages).toHaveLength(1);
    expect(detail.messages[0].senderKind).toBe("customer");
    expect(detail.lastPreview).toContain("pause chase emails");
  });

  it("they see it in their list and can read it back", async () => {
    const list = await listMyConversations(actorA);
    expect(list.some((c) => c.id === convoAId)).toBe(true);
    const detail = await getConversation(actorA, convoAId);
    expect(detail?.id).toBe(convoAId);
  });

  it("a business member starts a conversation scoped to THEIR business", async () => {
    const detail = await startConversation(actorBiz, {
      body: "Billing question from the progression side.",
      clientMsgId: "start-biz-1",
    });
    convoBizId = detail.id;
    expect(detail.businessId).toBe(businessId);
    expect(detail.agencyId).toBeNull();
    expect(detail.status).toBe("waiting_tsp");
  });
});

describe("tenant isolation (Law 7)", () => {
  it("agency B cannot read agency A's conversation", async () => {
    expect(await getConversation(actorB, convoAId)).toBeNull();
  });

  it("agency B cannot send into agency A's conversation", async () => {
    await expect(
      sendMessage(actorB, { conversationId: convoAId, body: "intrusion", clientMsgId: "intrude-1" }),
    ).rejects.toThrow(/not found/i);
  });

  it("agency B cannot mark agency A's conversation read", async () => {
    await expect(markRead(actorB, convoAId)).rejects.toThrow(/not found/i);
  });

  it("agency B's list never contains agency A's conversation", async () => {
    const list = await listMyConversations(actorB);
    expect(list.some((c) => c.id === convoAId)).toBe(false);
  });

  it("business members are bounded to their business (and vice versa)", async () => {
    expect(await getConversation(actorBiz, convoAId)).toBeNull();
    expect(await getConversation(actorA, convoBizId)).toBeNull();
    await expect(
      sendMessage(actorA, { conversationId: convoBizId, body: "cross", clientMsgId: "cross-1" }),
    ).rejects.toThrow(/not found/i);
  });

  it("an actor with no org is refused everywhere", async () => {
    await expect(listMyConversations(actorNoOrg)).rejects.toThrow(/agency or progression-business/i);
    await expect(
      startConversation(actorNoOrg, { body: "hello", clientMsgId: "noorg-1" }),
    ).rejects.toThrow(/agency or progression-business/i);
    expect(await getConversation(actorNoOrg, convoAId)).toBeNull();
    await expect(unreadCountFor(actorNoOrg)).rejects.toThrow(/agency or progression-business/i);
  });

  it("resolve/reopen are refused for customers", async () => {
    await expect(resolveConversation(actorA, convoAId)).rejects.toThrow(/Only TSP/i);
    await expect(reopenConversation(actorA, convoAId)).rejects.toThrow(/Only TSP/i);
  });
});

describe("idempotency + ordering", () => {
  it("a duplicate clientMsgId returns the existing message — nothing doubles", async () => {
    const first = await sendMessage(actorA, {
      conversationId: convoAId,
      body: "Second message from the customer.",
      clientMsgId: "dup-1",
    });
    const retry = await sendMessage(actorA, {
      conversationId: convoAId,
      body: "Second message from the customer.",
      clientMsgId: "dup-1",
    });
    expect(retry.id).toBe(first.id);
    const count = await prisma.supportMessage.count({
      where: { conversationId: convoAId, clientMsgId: "dup-1" },
    });
    expect(count).toBe(1);
  });

  it("messages come back ordered by createdAt ascending", async () => {
    await sleep(25);
    await sendMessage(actorA, { conversationId: convoAId, body: "Third message.", clientMsgId: "order-3" });
    const detail = await getConversation(actorA, convoAId);
    expect(detail).not.toBeNull();
    const times = detail!.messages.map((m) => m.createdAt.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(detail!.messages[0].clientMsgId).toBe("start-a-1");
    expect(detail!.messages[detail!.messages.length - 1].clientMsgId).toBe("order-3");
  });
});

describe("unread counts + status across sides", () => {
  it("customer sends → TSP side shows unread; customer side shows none", async () => {
    const superList = await listMyConversations(actorSuper);
    const row = superList.find((c) => c.id === convoAId);
    expect(row).toBeDefined();
    expect(row!.unreadCount).toBe(3); // the three customer messages, TSP never read
    expect(row!.status).toBe("waiting_tsp");
    // The opener has read state from creation; their own messages aren't unread.
    const aList = await listMyConversations(actorA);
    expect(aList.find((c) => c.id === convoAId)!.unreadCount).toBe(0);
  });

  it("TSP marks read → unread clears; TSP replies → customer side shows unread + waiting_customer", async () => {
    await markRead(actorSuper, convoAId);
    const afterRead = await listMyConversations(actorSuper);
    expect(afterRead.find((c) => c.id === convoAId)!.unreadCount).toBe(0);

    await sleep(25);
    const reply = await sendMessage(actorSuper, {
      conversationId: convoAId,
      body: "You can pause chasing from the file's settings — here's how.",
      clientMsgId: "tsp-reply-1",
    });
    expect(reply.senderKind).toBe("tsp");

    const convo = await prisma.supportConversation.findUnique({ where: { id: convoAId } });
    expect(convo!.status).toBe("waiting_customer");
    expect(convo!.lastPreview).toContain("pause chasing");

    const aList = await listMyConversations(actorA);
    expect(aList.find((c) => c.id === convoAId)!.unreadCount).toBe(1);
    expect(await unreadCountFor(actorA)).toBe(1);

    await markRead(actorA, convoAId);
    expect(await unreadCountFor(actorA)).toBe(0);
  });

  it("customer replying flips the status back to waiting_tsp", async () => {
    await sleep(25);
    await sendMessage(actorA, { conversationId: convoAId, body: "That worked, thanks.", clientMsgId: "a-4" });
    const convo = await prisma.supportConversation.findUnique({ where: { id: convoAId } });
    expect(convo!.status).toBe("waiting_tsp");
  });
});

describe("resolve → reopen transitions", () => {
  it("TSP resolves: status + stamps set", async () => {
    await resolveConversation(actorSuper, convoAId);
    const convo = await prisma.supportConversation.findUnique({ where: { id: convoAId } });
    expect(convo!.status).toBe("resolved");
    expect(convo!.resolvedAt).not.toBeNull();
    expect(convo!.resolvedById).toBe(superUser);
  });

  it("TSP reopens: back to open, stamps cleared", async () => {
    await reopenConversation(actorSuper, convoAId);
    const convo = await prisma.supportConversation.findUnique({ where: { id: convoAId } });
    expect(convo!.status).toBe("open");
    expect(convo!.resolvedAt).toBeNull();
    expect(convo!.resolvedById).toBeNull();
  });

  it("a customer reply into a resolved conversation reopens it as waiting_tsp", async () => {
    await resolveConversation(actorSuper, convoAId);
    await sleep(25);
    await sendMessage(actorA, { conversationId: convoAId, body: "Actually, one more thing…", clientMsgId: "a-5" });
    const convo = await prisma.supportConversation.findUnique({ where: { id: convoAId } });
    expect(convo!.status).toBe("waiting_tsp");
    expect(convo!.resolvedAt).toBeNull();
  });
});

describe("superadmin oversight", () => {
  it("superadmin sees every org's conversations, triage-ordered", async () => {
    const list = await listMyConversations(actorSuper);
    expect(list.some((c) => c.id === convoAId)).toBe(true);
    expect(list.some((c) => c.id === convoBizId)).toBe(true);
    // Triage: everything waiting_tsp sorts before everything that isn't.
    const firstNonWaiting = list.findIndex((c) => c.status !== "waiting_tsp");
    const lastWaiting = list.map((c) => c.status).lastIndexOf("waiting_tsp");
    if (firstNonWaiting !== -1 && lastWaiting !== -1) {
      expect(lastWaiting).toBeLessThan(firstNonWaiting);
    }
  });

  it("superadmin can reply into a business conversation too", async () => {
    const reply = await sendMessage(actorSuper, {
      conversationId: convoBizId,
      body: "Answering the billing question.",
      clientMsgId: "tsp-biz-1",
    });
    expect(reply.senderKind).toBe("tsp");
    const bizList = await listMyConversations(actorBiz);
    expect(bizList.find((c) => c.id === convoBizId)!.unreadCount).toBe(1);
  });
});

describe("Support marks the displayed message, even with different clocks", () => {
  const create = async (stamp: Date, name: string) => {
    const { id } = await startConversation(actorA, { body: name });
    const add = (suffix: string, createdAt: Date, senderKind = "tsp") => prisma.supportMessage.create({ data: {
      id: id + suffix, conversationId: id, senderUserId: superUser, senderKind, createdAt, body: suffix,
    } });
    const first = await add("01", stamp);
    return { id, first, add };
  };

  it("uses the saved reply time even if the database clock is ahead", async () => {
    const { id, first } = await create(new Date(Date.now() + 60_000), "Future reply");
    await markRead(actorA, id);
    expect((await getConversation(actorA, id))?.unreadCount).toBe(0);
    const saved = await prisma.supportReadState.findUniqueOrThrow({
      where: { conversationId_side: { conversationId: id, side: "customer" } },
    });
    expect(saved.lastReadAt).toEqual(first.createdAt);
    expect(saved.lastReadMessageId).toBe(first.id);
  });

  it("leaves a reply arriving after the displayed message unread and rejects a stale rewind", async () => {
    const { id, first, add } = await create(new Date(Date.now() + 60_000), "Two readers");
    const second = await add("02", new Date(first.createdAt.getTime() + 1));
    await markRead(actorA, id, prisma, first.id);
    expect((await getConversation(actorA, id))?.unreadCount).toBe(1);
    await markRead(actorA, id, prisma, second.id);
    await markRead(actorA, id, prisma, first.id);
    expect((await getConversation(actorA, id))?.unreadCount).toBe(0);
  });

  it("keeps equal timestamps in display order and the two sides independent", async () => {
    const { id, first, add } = await create(new Date(Date.now() + 60_000), "Equal time");
    await markRead(actorSuper, id, prisma, first.id);
    await markRead(actorA, id, prisma, first.id);
    const next = await add("02", first.createdAt);
    expect((await getConversation(actorA, id))?.messages.at(-1)?.id).toBe(next.id);
    expect((await getConversation(actorA, id))?.unreadCount).toBe(1);
    expect((await getConversation(actorSuper, id))?.unreadCount).toBe(0);
    await Promise.all([markRead(actorA, id, prisma, next.id), markRead(actorA, id, prisma, first.id)]);
    expect((await getConversation(actorA, id))?.unreadCount).toBe(0);
  });

  it("refuses an invisible note, an unrelated message and another organisation", async () => {
    const { id, first, add } = await create(new Date(Date.now() + 60_000), "Scoped receipt");
    const hidden = await add("02", first.createdAt, "system");
    await expect(markRead(actorA, id, prisma, hidden.id)).rejects.toThrow(/not found/i);
    await expect(markRead(actorA, convoAId, prisma, first.id)).rejects.toThrow(/not found/i);
    await expect(markRead(actorB, id, prisma, first.id)).rejects.toThrow(/not found/i);
    expect((await getConversation(actorA, id))?.unreadCount).toBe(1);
    await markRead(actorA, id);
    expect((await getConversation(actorA, id))?.unreadCount).toBe(0);
  });
});
