/** @jest-environment node */
import { billingPage } from "@/lib/mcp/billing-navigation";
import { agencyTab } from "@/lib/progression/agency-navigation";

const origin = "https://testing.example.invalid";

test.each([
  ["agency","/agent/account/billing"],
  ["plan","/agent/settings/billing"],
  ["settings","/agent/settings/business?area=invoices"],
  ["vat","/agent/settings/business?area=vat"],
  ["ledger","/agent/settings/invoices"],
] as const)("returns only the signed-in %s page, without session details", (key,path)=>{
  expect(billingPage(origin+"/api/mcp?irrelevant=1#old",key)).toEqual({openInTsp:origin+path});
});

test("the two client screens use their own invoice tabs",()=>{
  const old = billingPage(origin,"client","client-1","sales");
  const current = billingPage(origin,"client","client-1","fees");
  expect(old.openInTsp).toBe(origin+"/agent/clients/client-1?tab=sales");
  expect(agencyTab(new URL(current.openInTsp!).searchParams)).toBe("Fees & invoices");
});

test.each([undefined,"..","a/b","?tab=branding","path#tab","%2f","//other.invalid"] as const)(
  "invalid client references do not produce links",client=>expect(billingPage(origin,"client",client)).toEqual({}));

test("insecure or credential-bearing navigation is unavailable",()=>{
  expect(billingPage("http://testing.example.invalid","agency")).toEqual({});
  expect(billingPage("https://user@testing.example.invalid","ledger")).toEqual({});
});
