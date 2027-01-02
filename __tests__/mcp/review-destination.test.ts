/** @jest-environment node */
import { reviewDestination } from "@/lib/mcp/oauth/review-destination";

const authorize = "/api/mcp/oauth/authorize?response_type=code&client_id=a&redirect_uri=https%3A%2F%2Fclient.example%2Fcallback&code_challenge=x&code_challenge_method=S256&state=a%2Bb%26c";

it.each([authorize, "/confirm-action?ref=abc_1"])("resumes only a TSP review GET (%s)", url => {
  expect(reviewDestination(url)).toBe(url);
});
it.each([undefined, "", "//external.example", "https://external.example/confirm-action?ref=1",
  "/\\external.example/confirm-action?ref=1", "/agent/hub", "/confirm-action", "/confirm-action?ref=",
  "/confirm-action?ref=first&ref=second", "/confirm-action?ref=1&approve=true", "/confirm-action?ref=1#fragment",
  "/confirm-action?ref=1\n", "/api/mcp/oauth/authorize?response_type=code", authorize + "&client_id=b",
  "/api/mcp/oauth/token?ref=1", "/api/../confirm-action?ref=abc",
])("refuses unrelated or ambiguous input %s", url => {
  expect(reviewDestination(url)).toBeNull();
});
test("ambiguous and external destinations fall back to regular sign-in", () => {
  expect(reviewDestination([authorize, "/confirm-action?ref=abc"])).toBeNull();
});
