// Run with node --test __tests__/staging-deploy.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
const { runInNewContext } = require("node:vm");

const source = readFileSync("scripts/vercel-db-deploy.mjs", "utf8")
  .split("\n").filter(line => !line.startsWith("import ") && !line.startsWith("#!")).join("\n");
const schema = readFileSync("prisma/schema.prisma", "utf8");
const direct = "postgresql://test@db.etidawkbqctarmsdjoxp.supabase.co:5432/test";
const pool = "postgresql://test.etidawkbqctarmsdjoxp@us.pooler.supabase.com:6543/test";
const other = "postgresql://test@127.0.0.1/test";

function deploy(commands, overrides, model = schema) {
  runInNewContext(source, {
    URL, createHash, readFileSync: () => model, console: { log() {} },
    process: { env: {
      VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "staging",
      DATABASE_URL: pool, DIRECT_URL: direct, ...overrides,
    } },
    execSync: cmd => commands.push(cmd),
  });
}

test("the staging branch and previews sharing staging only verify the reviewed schema", () => {
  for (const overrides of [{}, { VERCEL_GIT_COMMIT_REF: "other" }, { DIRECT_URL: undefined }]) {
    const commands = [];
    deploy(commands, overrides);
    assert.deepEqual(commands, ["verify-staging-schema", "verify-client-terms",
      "verify-staging-appointments", "verify-staging-mcp"]
      .map(name => "npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/" + name + ".sql"));
  }
});

test("unreviewed schemas and inconsistent staging targets stop before any command", () => {
  for (const [overrides, model] of [
    [{}, schema + "// changed"], [{ VERCEL_GIT_COMMIT_REF: "other" }, "changed"],
    [{ DIRECT_URL: other }], [{ DATABASE_URL: other }],
    [{ DATABASE_URL: other, DIRECT_URL: other }], [{ DATABASE_URL: undefined }],
  ]) {
    const commands = [];
    assert.throws(() => deploy(commands, overrides, model), /Unverified staging/);
    assert.deepEqual(commands, []);
  }
});
