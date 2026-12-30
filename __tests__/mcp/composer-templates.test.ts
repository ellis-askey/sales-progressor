/** @jest-environment node */
import type { Session } from "next-auth";
import type { Prisma } from "@prisma/client";
import { readTemplates, templatePlan } from "@/lib/services/mcp-email-templates";
import { varTokenHtml, TEMPLATE_VAR_KEYS } from "@/lib/email/templates/variables";
import { personalChange, businessChange } from "@/lib/mcp/actions/account-requests";

const session = { user: { id: "member", role: "negotiator", agencyId: "office" } } as Session;
const director = { user: { ...session.user, role: "director" } } as Session;
const sketch = {
  id: "example", scope: "personal", name: "Example", description: null, subject: null,
  createdByUserId: "member", agencyId: "office", progressionBusinessId: null, updatedAt: new Date(0),
  body: '<p>Hello ' + varTokenHtml("buyer_name") + '</p><a href="https://private.invalid">Link</a><img src="private-path">',
};
function storage(value: typeof sketch = sketch) {
  const emailTemplate = {
    findFirstOrThrow: jest.fn(async () => value),
    updateMany: jest.fn(async () => ({ count: 1 })),
    create: jest.fn(async (_input: { data: { body: string } }) => ({ id: "saved" })),
    deleteMany: jest.fn(async () => ({ count: 1 })),
  };
  return { db: { emailTemplate } as unknown as Prisma.TransactionClient, emailTemplate };
}

it("provides plain wording without attributes and distinguishes missing from supplied values", async () => {
  const { db } = storage();
  const input = { templateRef: sketch.id };
  const unfilled = await readTemplates(db, session, "personal", input, { buyer_name: null });
  expect(unfilled.template).toMatchObject({ message: "Hello {{buyer_name}}\n\nLink", missing: ["buyer_name"], formatted: true });
  expect(JSON.stringify(unfilled)).not.toMatch(/private\.invalid|private-path|data-token/);
  const filled = await readTemplates(db, session, "personal", input, { buyer_name: "Test" });
  expect(filled.template).toMatchObject({ message: "Hello Test\n\nLink", missing: [] });
});

it("keeps formatting during a rename and explicitly reviews sharing the full content", async () => {
  const { db, emailTemplate } = storage();
  const plan = await templatePlan(db, session, "personal",
    { operation: "saveTemplate", templateRef: sketch.id, name: "Revised" }, true);
  expect(emailTemplate.updateMany).not.toHaveBeenCalled();
  await plan.apply("review");
  expect(emailTemplate.updateMany).toHaveBeenCalledWith(expect.objectContaining({
    data: expect.objectContaining({ body: sketch.body, name: "Revised" }),
  }));
  const move = { operation: "templateVisibility", templateRef: sketch.id, visibility: "company" } as const;
  await expect(templatePlan(db, session, "company", move, true)).rejects.toThrow();
  await expect(templatePlan(db, director, "company", move, false)).rejects.toThrow();
  const proposal = await templatePlan(db, director, "company", move, true);
  expect(proposal.body).toContain(sketch.body);
  expect(proposal.body?.split("\n")[0]).not.toMatch(/private/);
});

it("turns every supported variable into a native token and treats typed markup as text", async () => {
  const { db, emailTemplate } = storage();
  const message = "<b>Example</b> " + TEMPLATE_VAR_KEYS.map(key => "{{" + key + "}}").join(" ");
  const plan = await templatePlan(db, session, "personal", { operation: "saveTemplate", name: "Example", message }, true);
  expect(emailTemplate.create).not.toHaveBeenCalled();
  await plan.apply("review");
  const input = emailTemplate.create.mock.calls[0][0];
  expect(input.data.body).toContain("&lt;b&gt;Example&lt;/b&gt;");
  for (const key of TEMPLATE_VAR_KEYS) expect(input.data.body).toContain(varTokenHtml(key));
});

it("keeps visibility, template ownership and duplication in their permitted areas", () => {
  const move = { operation: "templateVisibility", templateRef: sketch.id, visibility: "company" };
  expect(personalChange.safeParse(move).success).toBe(false);
  expect(businessChange.safeParse(move).success).toBe(true);
  expect(businessChange.safeParse({ operation: "duplicateTemplate", templateRef: sketch.id }).success).toBe(false);
  for (const extra of [{ agencyId: "elsewhere" }, { createdByUserId: "another" }, { scope: "company" },
    { name: " ".repeat(5) }, { name: "x".repeat(121) }, { subject: "subject\r\nsecond line" }]) {
    expect(personalChange.safeParse({ operation: "saveTemplate", name: "Example", message: "Hello", ...extra }).success).toBe(false);
  }
});
