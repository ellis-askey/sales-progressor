/** @jest-environment node */
import { addProfilePhone } from "@/app/actions/profile";

const mockUpdate = jest.fn();
const mockSession = jest.fn();
jest.mock("@/lib/prisma", () => ({
  prisma: { user: { updateMany: (args: unknown) => mockUpdate(args) } },
}));
jest.mock("@/lib/session", () => ({ requireSession: () => mockSession() }));
jest.mock("next/cache", () => ({ revalidatePath: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSession.mockResolvedValue({ user: { id: "me" } });
});

it("fills only the signed-in user's missing profile number using profile formatting", async () => {
  mockUpdate.mockResolvedValue({ count: 1 });
  expect((await addProfilePhone("07700 900123")).error).toBeNull();
  expect(mockUpdate).toHaveBeenCalledWith({
    where: { id: "me", OR: [{ phone: null }, { phone: "" }] },
    data: { phone: "+44 7700 900123" },
  });
});

it("doesn't mark setup complete if another tab has already filled the number", async () => {
  mockUpdate.mockResolvedValue({ count: 0 });
  expect((await addProfilePhone("07700 900123")).error).toBeTruthy();
});

it.each(["", "123", "call 07700 900123", "01234567890123456"])("rejects %s without writing", async (value) => {
  expect((await addProfilePhone(value)).error).toBeTruthy();
  expect(mockUpdate).not.toHaveBeenCalled();
});

it("blocks changes during impersonation", async () => {
  mockSession.mockResolvedValue({ user: { id: "me", viewAsOperatorId: "other" } });
  expect((await addProfilePhone("07700 900123")).error).toBeTruthy();
  expect(mockUpdate).not.toHaveBeenCalled();
});
