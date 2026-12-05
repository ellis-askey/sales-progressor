/**
 * @jest-environment node
 *
 * Phase 2 defect 4 — checkpoint exchange-gate report accuracy.
 *
 * confirmCheckpoint must report `gateOpened` from what the canonical gate helper
 * (maybeUnlockExchangeGate) ACTUALLY did, never hardcode it true whenever a blocking
 * checkpoint completes. On Acceptance Court, C1 (purchaser) was confirmed while C2
 * (vendor) stayed open and blocking, so maybeUnlockExchangeGate correctly left the gate
 * LOCKED (VM18/PM25 verified `locked` on staging) — yet confirmCheckpoint returned
 * gateOpened:true, which the MCP relayed as "the exchange gate was opened (no other
 * blocker remained)". These tests pin the corrected contract: gateOpened mirrors the
 * helper's real result, so the MCP/UI can never claim the gate opened while a blocker
 * holds it shut. (confirmCheckpoint imports server-only via milestones, so this runs as a
 * jest unit test, not the node RLS harness — the gate helper's own blocker logic, incl.
 * hasOpenBlockingCheckpoints, is exercised separately and was confirmed against staging.)
 */

jest.mock("server-only", () => ({}), { virtual: true });
jest.mock("@/lib/prisma", () => ({ prisma: {} }));
jest.mock("@/lib/services/notifications", () => ({ createNotification: jest.fn() }));
jest.mock("@/lib/services/push", () => ({ pushToContact: jest.fn() }));
jest.mock("@/lib/services/file-people", () => ({ filePeopleIds: jest.fn(() => []) }));
jest.mock("@/lib/services/milestones", () => ({
  maybeUnlockExchangeGate: jest.fn(),
  maybeLockExchangeGate: jest.fn(),
}));

import { confirmCheckpoint } from "@/lib/services/checkpoints";
import { maybeUnlockExchangeGate } from "@/lib/services/milestones";

const unlockMock = maybeUnlockExchangeGate as jest.Mock;

function mockDb(cp: { blocksExchange: boolean; showTo: string; confirmations: Array<{ party: string }> }) {
  return {
    checkpoint: {
      findUnique: jest.fn(async () => ({
        id: "cp1",
        label: "ACC-C1",
        showTo: cp.showTo,
        blocksExchange: cp.blocksExchange,
        archivedAt: null,
        confirmations: cp.confirmations,
        transaction: { id: "tx1", serviceType: "self_managed", assignedUserId: null, agentUserId: "agent1" },
      })),
    },
    checkpointConfirmation: { create: jest.fn(async () => ({})) },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any;
}

const by = { kind: "user" as const, id: "u1", name: "Tester" };

beforeEach(() => jest.clearAllMocks());

test("defect 4: another blocker remains -> helper returns false -> gateOpened is FALSE (complete, gate shut)", async () => {
  unlockMock.mockResolvedValue(false); // the canonical helper leaves the gate LOCKED (e.g. C2 still open)
  const db = mockDb({ blocksExchange: true, showTo: "purchaser", confirmations: [] });
  const res = await confirmCheckpoint({ checkpointId: "cp1", party: "purchaser", by }, db);
  expect(res.changed).toBe(true);
  expect(res.nowComplete).toBe(true); // purchaser is the only required party for showTo:"purchaser"
  expect(res.blocksExchange).toBe(true);
  expect(res.gateOpened).toBe(false); // the fix: NOT hardcoded true just because a blocking cp completed
  expect(unlockMock).toHaveBeenCalledTimes(2); // both sides attempted (exchange is joint)
});

test("defect 4: no other blocker -> helper opens the gate -> gateOpened is TRUE", async () => {
  unlockMock.mockResolvedValueOnce(false).mockResolvedValueOnce(true); // vendor no-op, purchaser flips it open
  const db = mockDb({ blocksExchange: true, showTo: "purchaser", confirmations: [] });
  const res = await confirmCheckpoint({ checkpointId: "cp1", party: "purchaser", by }, db);
  expect(res.nowComplete).toBe(true);
  expect(res.gateOpened).toBe(true);
});

test("defect 4: completing a NON-blocking checkpoint never touches or reports the gate", async () => {
  const db = mockDb({ blocksExchange: false, showTo: "purchaser", confirmations: [] });
  const res = await confirmCheckpoint({ checkpointId: "cp1", party: "purchaser", by }, db);
  expect(res.blocksExchange).toBe(false);
  expect(res.gateOpened).toBe(false);
  expect(unlockMock).not.toHaveBeenCalled();
});

test("defect 4: confirming a NON-final party does not complete or open (gate helper not called)", async () => {
  // showTo "both" needs vendor + purchaser; confirming only vendor leaves it incomplete.
  const db = mockDb({ blocksExchange: true, showTo: "both", confirmations: [] });
  const res = await confirmCheckpoint({ checkpointId: "cp1", party: "vendor", by }, db);
  expect(res.nowComplete).toBe(false);
  expect(res.gateOpened).toBe(false);
  expect(unlockMock).not.toHaveBeenCalled();
});
