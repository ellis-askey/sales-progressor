/** @jest-environment node */
import { webcrypto } from "node:crypto";
import { resumeChaseOperation } from "@/lib/reminders/chase-operation";

const storage = new Map<string, string>();
const locks = new Map<string, Promise<unknown>>();
const intent = ["fixture-agent", "fixture-sale", ["fixture-task"], "email", "example.invalid", "Private draft"];

beforeEach(() => {
  storage.clear();
  locks.clear();
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  } });
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { locks: {
    request(name: string, run: () => Promise<unknown>) {
      const next = (locks.get(name) ?? Promise.resolve()).then(run);
      locks.set(name, next.catch(() => undefined));
      return next;
    },
  } } });
});

test("a reopened or refreshed drawer resumes its ID and known delivery state without persisting draft text", async () => {
  const first = await resumeChaseOperation(intent);
  await first.run(async (state) => { state.setDelivery("accepted", false); });
  const reopened = await resumeChaseOperation(intent);
  expect(reopened.id).toBe(first.id);
  await reopened.run(async (state) => {
    expect(state.delivery).toBe("accepted");
    expect(state.sentHistoryRecorded).toBe(false);
    state.finish();
  });
  expect(JSON.stringify([...storage])).not.toContain("Private draft");
  expect((await resumeChaseOperation(intent)).id).not.toBe(first.id);
});

test("concurrent browser attempts share the ID and an already finished attempt does not run again", async () => {
  const [a, b] = await Promise.all([resumeChaseOperation(intent), resumeChaseOperation(intent)]);
  expect(a.id).toBe(b.id);
  const action = jest.fn(async (state) => state.finish());
  await Promise.all([a.run(action), b.run(action)]);
  expect(action).toHaveBeenCalledTimes(1);
});

test("known email rejection can retry, while an unconfirmed outcome is remembered", async () => {
  const first = await resumeChaseOperation(intent);
  await first.run(async (state) => {
    state.setDelivery("unconfirmed");
    state.setDelivery("ready");
  });
  const retry = await resumeChaseOperation(intent);
  expect(retry.id).toBe(first.id);
  await retry.run(async (state) => {
    expect(state.delivery).toBe("ready");
    state.setDelivery("unconfirmed");
  });
  await (await resumeChaseOperation(intent)).run(async (state) => expect(state.delivery).toBe("unconfirmed"));
});