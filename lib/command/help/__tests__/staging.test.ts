/** @jest-environment node */
jest.mock("server-only", () => ({}), {virtual:true});
import {readerSource} from "../../../help/reader-source";

describe("Help review isolation", () => {
  const original = process.env;
  afterEach(() => { process.env = original; });
  it.each([
    ["production", "staging", false],
    ["production", "master", false],
    ["preview", "feature/help", false],
    ["preview", "staging", true],
    ["", "", false],
  ] as const)("limits drafts for %s on %s", (env, branch, enabled) => {
    process.env = {...original, VERCEL_ENV:env, VERCEL_GIT_COMMIT_REF:branch};
    const query = readerSource();
    expect(query.text).toContain("r.decision = 'approved'");
    expect(query.text.includes("r.decision = 'draft'")).toBe(enabled);
    if (enabled) {
      expect(query.text).toContain("later.version > r.version");
      expect(query.text).toContain("r.actor IS NULL");
      const preview = Object.keys(JSON.parse(String(query.values[0])));
      expect(preview).toHaveLength(112);
      expect(preview).not.toContain("help.w035");
      expect(preview).toEqual(expect.arrayContaining(["help.w034", "help.w087"]));
    }
  });
});
