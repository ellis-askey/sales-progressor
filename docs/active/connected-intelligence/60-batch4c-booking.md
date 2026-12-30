# Booking management • pilot review

Port of 831afc89 and the five 24 December worktree corrections onto published staging plus the Add Sale branch. The earlier feature worktree is preserved. No staging seed, credential, secret scan exception or deployment is part of this port.

Survey and valuation use `preview_manage_booking` and `manage_booking`. The eligible professional reviews the sale, appointment, key collection, consequences and reason, then approves independently. Confirm a buyer's provisional booking, move a confirmed booking, or release a provisional booking silently or as not required. Recording a new booking stays in the existing milestone flow.

The restricted read resolves the current buyer and a single matching appointment. A changed date, edit timestamp, buyer, mortgage offer, delivery mode or day invalidates the preview. The application bridge checks ownership, locks the sale and appointment and checks the current snapshot again. Approval consumption verifies the actor even on the application role. An intercepted confirmation stops before notifications. The ordinary UI passes no approval hook.

Verification on 30 December with `node --import tsx --import ./scripts/e2e-server-only-loader.mjs scripts/phase4-4c-verify.ts` on disposable Postgres with external delivery disabled passed 47 checks. Direct service fixtures construct bindings. The handler exercise mints a preview, simulates approval on the isolated DB, verifies a stale edit, confirms once and retries. No native connector, production delivery or staging sign-off is implied.

Help impact: investigate — help.w019, help.w036, help.w037, help.w039, help.w040 and help.w050 keep their existing app steps. Additional connector instructions require a restricted draft and owner review before release.

On staging, use fictional files with two separate businesses. Confirm and reschedule each type, reject a pending approval and retry a spent one. Check for held delivery and no other buyer changes. Recheck normal app operations and all inherited gates in [59](59-batch4b-d8-closure.md).
