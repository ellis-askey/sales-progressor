// Deploy the current working tree to staging AND repoint the stable staging URL at it, in ONE step.
//
// ⚠️ DO NOT USE FOR MCP (Connected Intelligence) CHANGES. `vercel deploy` produces a BRANCHLESS
// Preview deployment (no githubCommitRef), so the branch-scoped Preview(staging) MCP env vars
// (MCP_TOKEN_SECRET / MCP_DATABASE_URL / MCP_PUBLIC_BASE_URL) are NOT injected and the connector
// fails to connect. MCP deploys MUST be git-triggered: `git push origin staging` then
// `npm run staging:alias`. See docs/active/connected-intelligence/47-phase3-deployment-readiness.md §6h.
//
// Why this exists: Vercel's automatic branch aliasing is broken for this project (perf audit F3), and
// staging is deployed via `vercel deploy` (CLI) whose deployments carry no githubCommitRef — so the
// git-push-based point-staging-alias.mjs can't find them. This script OWNS the deploy, so it knows the
// exact deployment URL to alias. It gives the founder's required guarantees:
//   • ONE permanent staging URL (the stable branch URL below) that the connector never has to change.
//   • The URL follows the latest SUCCESSFUL deploy only: `vercel deploy` blocks until READY and exits
//     non-zero on a failed build, so a FAILED build never reaches the alias step — the last working
//     deployment stays live.
//   • No separate manual alias step: deploy + repoint are one command.
//   • Uses the Preview (staging) env (MCP_DATABASE_URL / MCP_TOKEN_SECRET / MCP_PUBLIC_BASE_URL), so the
//     restricted DB role, delivery interception and the stable OAuth origin are consistent.
//
//   npm run deploy:staging
//
// Uses the local Vercel CLI auth (no token in the repo). Registered in docs/SCRIPTS_REGISTRY.md (Law 15);
// lifetime: ongoing until Vercel's native branch aliasing works again (then delete + revert to git push).
import { execSync } from "node:child_process";

const BRANCH_URL = "salesprogressor-git-staging-ellis-askeys-projects.vercel.app";
const sh = (cmd) => execSync(cmd, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

console.log("Deploying the current working tree to staging (Vercel Preview, staging Supabase)...");
let url;
try {
  // Preview deploy (no --prod). Blocks until the build is READY; stdout ends with the deployment URL.
  // A failed build throws here, so we never reach the alias step and the stable URL is left untouched.
  // --archive=tgz uploads the project as a single tgz (reliable for large source trees; avoids the
  // partial/stale upload that can accompany a many-file deploy). Safeguard added after the 2026-12-13 incident.
  // (Also avoids Vercel's 15000-file + 10mb per-file upload caps when the local tree carries build artifacts.)
  const out = sh("npx vercel deploy --yes --archive=tgz");
  url = out.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith("https://")).pop();
} catch (e) {
  console.error("Deploy FAILED — the stable staging URL still points at the last working deployment.");
  console.error(e.stdout || e.stderr || e.message);
  process.exit(1);
}
if (!url) {
  console.error("No deployment URL returned; aborting so the stable URL is left unchanged.");
  process.exit(1);
}
console.log(`Deployed + READY: ${url}`);
console.log(`Repointing https://${BRANCH_URL} at the new deployment...`);
console.log(sh(`npx vercel alias set ${url} ${BRANCH_URL} 2>&1`));
console.log(`Done. https://${BRANCH_URL} now serves the new build. The MCP connector URL never changes.`);
