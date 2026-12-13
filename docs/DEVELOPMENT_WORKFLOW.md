# Development delivery workflow (standing instruction)

**Founder-set, 2026-12-13. Binding on every session (Claude Code, humans, tooling).**

At the end of **every completed implementation or correction run**:

1. **Commit** all relevant code, tests and documentation for the run.
2. **Push** the commits to the **current dedicated feature branch** on GitHub (never straight to
   `staging` or `master`).
3. **Report** back, concisely:
   - branch name,
   - commit hash(es),
   - a concise change summary,
   - test results (what was run + outcome),
   - outstanding findings / limitations.
4. **Never** include secrets, credentials or unrelated changes in a commit (one concern per PR — Law 5;
   Hard rule: never commit `.env` or any file containing secrets).
5. **Do not merge into `staging` or production, or deploy / authorise deployment, without explicit
   founder approval.** Deployment is a separate, explicitly-approved step — not part of a normal run.

**Why:** an external reviewer (ChatGPT, with direct GitHub read access) independently reviews each
implementation on its feature branch **before** we proceed to integration or deployment. Pushing the
branch and reporting the handles above is what enables that review.

**Relationship to the isolated-worktree deploy process:** the git-triggered staging deploy
(`git push origin staging` + `npm run staging:alias`, re-trigger on webhook flake) remains the
mechanism — but it is only run **after** explicit approval, never as the tail of an ordinary run.

See also: Law 2 (verify before claiming done), Law 5 (one concern per PR), Law 3 (migrations staging
first), and `docs/DEFINITION_OF_DONE.md`.
