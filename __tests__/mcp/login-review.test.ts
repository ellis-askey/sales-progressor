/** @jest-environment node */
import React from "react";
import LoginPage from "@/app/login/page";
import { getSession } from "@/lib/session";

jest.mock("@/lib/session", () => ({ getSession: jest.fn() }));
jest.mock("@/components/login/WarmLoginForm", () => ({ WarmLoginForm: () => null }));
jest.mock("@/lib/auth/apple", () => ({ appleEnabled: false }));
jest.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(url); } }));

// The test runner compiles JSX using the classic runtime.
beforeAll(() => { Object.assign(globalThis, { React }); });
afterAll(() => { Reflect.deleteProperty(globalThis, "React"); });
const requested = "/confirm-action?ref=local-review";
const page = (callbackUrl?: string) => LoginPage({ searchParams: Promise.resolve({ callbackUrl }) });
const signedIn = (role: string, needsSignupCompletion = false) =>
  (getSession as jest.Mock).mockResolvedValue({ user: { id: "active", role, needsSignupCompletion } });

test("the sign-in form resumes a pending review through the server, without submitting approval", async () => {
  (getSession as jest.Mock).mockResolvedValue(null);
  const form = await page(requested);
  expect(form.props.resume).toBe("/login?callbackUrl=" + encodeURIComponent(requested));
  expect((await page("//outside.example")).props.resume).toBeUndefined();
});
test("a revoked session must sign in again instead of bouncing back to the review", async () => {
  (getSession as jest.Mock).mockResolvedValue({ user: { id: "", role: "director" } });
  expect((await page(requested)).props.resume).toBe("/login?callbackUrl=" + encodeURIComponent(requested));
});
test("ordinary login, incomplete accounts and privileged accounts retain their destinations", async () => {
  signedIn("director");
  await expect(page()).rejects.toThrow("/agent/hub");
  await expect(page("https://outside.example")).rejects.toThrow("/agent/hub");
  await expect(page(requested)).rejects.toThrow(requested);
  signedIn("superadmin");
  await expect(page(requested)).rejects.toThrow("/command/overview");
  signedIn("director", true);
  await expect(page(requested)).rejects.toThrow("/signup/complete");
});
