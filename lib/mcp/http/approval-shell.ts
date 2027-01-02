import { PERSONAL, BUSINESS, SUPPORT } from "../oauth/permissions";

export const esc = (s: string) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
// ── presentation ─────────────────────────────────────────────────────────────
// VISUAL-ONLY layer. It reuses the canonical TSP authentication design language (app/login:
// the photo background + fade-in, the card entrance animation, card geometry/shadow, the
// PageTitle heading type, the coral primary button, reduced-motion handling) applied to a
// dependency-free server-rendered page. Branding is implicit (no logo/wordmark on the card);
// the requested action is the heading. NONE of the approval semantics, routing, CSRF,
// bound-actor or lifecycle logic below is changed by this layer.
const CORAL = "#FF6B4A";
const CORAL_HOVER = "#E55B3D";

// Canonical chrome shared by every state (pending / login / all terminal states), so the
// whole approval experience is one visual system. `terminal` just trims the heading size for
// the minimal outcome cards.
export function shell(title: string, inner: string, terminal = false): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/><title>${esc(title)}</title>
  <style>
    :root{color-scheme:light dark;
      --ink:#2D1810;--muted:rgba(45,24,16,.58);--faint:rgba(45,24,16,.42);
      --card:#fff;--card-border:rgba(23,23,30,.06);--card-shadow:0 18px 50px rgba(30,20,15,.10),0 4px 14px rgba(30,20,15,.05);
      --hair:rgba(45,24,16,.10);--panel:rgba(45,24,16,.035);--coral:${CORAL};--coral-hover:${CORAL_HOVER};
      --veil:radial-gradient(60% 55% at 50% 48%,rgba(255,255,255,.72) 0%,rgba(255,255,255,.20) 55%,rgba(255,255,255,0) 100%);
      --bg-base:#fff;--danger:#C0392B}
    @media (prefers-color-scheme:dark){:root{
      --ink:#F4F1EE;--muted:rgba(244,241,238,.62);--faint:rgba(244,241,238,.42);
      --card:#1b1b20;--card-border:rgba(255,255,255,.08);--card-shadow:0 22px 60px rgba(0,0,0,.55);
      --hair:rgba(255,255,255,.10);--panel:rgba(255,255,255,.04);
      --veil:radial-gradient(70% 60% at 50% 40%,rgba(44,38,52,.55) 0%,rgba(20,18,24,.82) 70%,rgba(14,12,18,.95) 100%);
      --bg-base:#121016;--danger:#F2766A}}
    *{box-sizing:border-box}html,body{margin:0}
    body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif;background:var(--bg-base);color:var(--ink);min-height:100vh;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:28px 16px;-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
    .bg{position:fixed;inset:0;z-index:0;background:var(--bg-base) center/cover no-repeat}
    @media (prefers-color-scheme:light){.bg{background-image:url(/auth-bg-desktop.png)}}
    @media (prefers-color-scheme:light) and (max-width:1024px){.bg{background-image:url(/auth-bg-tablet.png)}}
    @media (prefers-color-scheme:light) and (max-width:640px){.bg{background-image:url(/auth-bg-mobile.png)}}
    .veil{position:fixed;inset:0;z-index:1;background:var(--veil)}
    .wrap{position:relative;z-index:10;width:100%;max-width:440px}
    .card{background:var(--card);border:1px solid var(--card-border);border-radius:18px;box-shadow:var(--card-shadow);padding:26px 28px}
    @keyframes enter{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:none}}
    @keyframes bgfade{from{opacity:0}to{opacity:1}}
    .enter{animation:enter 560ms cubic-bezier(.22,1,.36,1) both}
    .bgenter{animation:bgfade 820ms ease both}
    @media (prefers-reduced-motion:reduce){.enter,.bgenter{animation:none}}
    h1{font-size:${terminal ? "22px" : "25px"};font-weight:600;color:var(--ink);letter-spacing:-.01em;line-height:1.18;margin:0}
    .id{font-size:12px;color:var(--faint);margin:0 0 15px}
    .addr{font-size:13px;color:var(--muted);margin:9px 0 0}
    .lead{font-size:13px;color:var(--muted);line-height:1.55;margin:18px 0 7px}
    .sub{font-size:13.5px;color:var(--muted);line-height:1.55;margin:9px 0 0}
    .kv{border:1px solid var(--hair);border-radius:12px;overflow:hidden;margin:4px 0 0}
    .kv div{display:flex;gap:12px;padding:11px 14px;font-size:13.5px;border-top:1px solid var(--hair)}
    .kv div:first-child{border-top:0}
    .kv .k{color:var(--muted);flex:0 0 116px}
    .kv .v{color:var(--ink);word-break:break-word}
    .connection .id,.connection .sub,.connection .consent{color:var(--ink)}
    .connection .id{margin-top:8px;overflow-wrap:anywhere}
    .connection .kv div{display:grid;gap:4px}
    .connection .kv .v{overflow-wrap:anywhere;font-weight:600}
    .connection fieldset{min-width:0;margin:18px 0 0;padding:0;border:0}
    .connection legend{font-size:14px;font-weight:600;padding:0}
    .connection label{display:flex;align-items:center;gap:10px;margin:0;padding:10px 0;color:var(--ink);font-size:13px;line-height:1.45;cursor:pointer}
    .connection label+label{border-top:1px solid var(--hair)}
    .connection label:hover strong,.connection label:active strong{text-decoration:underline}
    .connection input[type=checkbox]{width:18px;height:18px;flex-shrink:0;margin:0;padding:0;accent-color:var(--coral);cursor:pointer}
    .connection input:focus-visible,.connection button:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
    .connection .btn:active{box-shadow:inset 0 0 0 2px var(--ink)}
    .seclabel{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--faint);margin:18px 0 6px}
    .email{border:1px solid var(--hair);border-radius:12px;overflow:hidden;margin:4px 0 0}
    .email .efrom{padding:10px 14px;border-bottom:1px solid var(--hair);font-size:12.5px;color:var(--muted)}
    .email .efrom b{color:var(--ink);font-weight:600}
    .email .ebody{padding:13px 15px;white-space:pre-wrap;font-size:13.5px;line-height:1.62;color:var(--ink)}
    .msg{white-space:pre-wrap;background:var(--panel);border:1px solid var(--hair);border-radius:12px;padding:13px 15px;font-size:13.5px;line-height:1.6;color:var(--ink);margin:4px 0 0}
    .ev{border:1px solid var(--hair);border-radius:12px;overflow:hidden;margin:4px 0 0}
    .ev .item{padding:10px 14px;border-top:1px solid var(--hair)}
    .ev .item:first-child{border-top:0}
    .ev .role{font-size:13px;font-weight:600;color:var(--ink)}
    .ev .meta{font-size:12px;color:var(--muted);margin-top:2px}
    .exp{font-size:12.5px;color:var(--muted);margin:16px 0 0}
    .exp .exp-v{font-variant-numeric:tabular-nums;font-weight:600;color:var(--ink)}
    .exp.exp-soon .exp-v{color:var(--coral)}
    .consent{font-size:12.5px;color:var(--muted);line-height:1.55;background:var(--panel);border:1px solid var(--hair);border-radius:12px;padding:12px 14px;margin:16px 0 0}
    .consent b{color:var(--ink);font-weight:600}
    .note{font-size:12px;color:var(--faint);line-height:1.5;margin:15px 0 0}
    .staging{display:inline-block;font-size:11px;font-weight:600;letter-spacing:.04em;color:var(--coral);border:1px solid var(--coral);border-radius:999px;padding:3px 10px;margin:0 0 14px}
    form{margin:0}
    label{display:block;font-size:12px;color:var(--muted);margin:14px 0 5px}
    input{width:100%;border:1px solid var(--hair);border-radius:10px;padding:12px 13px;font-size:14px;background:var(--card);color:var(--ink);font-family:inherit}
    input:focus{outline:2px solid var(--coral);outline-offset:1px;border-color:transparent}
    .actions{display:flex;gap:10px;margin-top:22px}
    .btn{flex:1;min-height:48px;border-radius:10px;font-size:14px;font-weight:600;font-family:inherit;cursor:pointer;border:1px solid transparent;transition:background .12s ease,color .12s ease,border-color .12s ease}
    .btn-primary{background:var(--coral);color:#fff}
    .btn-primary:hover{background:var(--coral-hover)}
    .btn-ghost{background:transparent;color:var(--muted);border-color:var(--hair)}
    .btn-ghost:hover{color:var(--ink);border-color:var(--muted)}
    .err{background:color-mix(in srgb,var(--danger) 12%,transparent);border:1px solid color-mix(in srgb,var(--danger) 35%,transparent);color:var(--danger);border-radius:10px;padding:10px 12px;font-size:13px;margin:0 0 12px}
    .state{display:flex;align-items:center;gap:11px}
    .state .dot{width:24px;height:24px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;font-size:14px;font-weight:700;line-height:1}
    .state-positive .dot{background:color-mix(in srgb,var(--coral) 16%,transparent);color:var(--coral)}
    .state-neutral .dot{background:var(--panel);color:var(--muted)}
    .state-negative .dot{background:color-mix(in srgb,var(--danger) 14%,transparent);color:var(--danger)}
  </style></head><body>
    <div class="bg bgenter" aria-hidden="true"></div><div class="veil" aria-hidden="true"></div>
    <div class="wrap enter"><div class="card">${inner}</div></div>
  </body></html>`;
}

export interface ConnectionReview {
  name: string;
  destination: string;
  write: boolean;
  staging: boolean;
  options?: string[];
}

// The preview never receives a grant or CSRF token and has no form action.
export function connectionReviewPage(data: ConnectionReview, submit?: { grantId: string; csrf: string }) {
  const heading = data.write ? "Allow access to read and change sales?" : "Allow read-only access to sales?";
  const choices = [
    [PERSONAL, "Personal settings and drafts", "Your profile, alerts, reminders, welcome call script, Hub weather postcode, sending addresses and personal and shared email templates. Share the number of phone alert registrations and when a notification service last accepted an alert. Share your email signature text and sign-off. Changes and test emails to your own address need separate approval. Share setup progress, inbox addresses, sync status and whether your chase writing style has been learned. Your own New sale drafts include property and contact details. Sharing a memorandum needs permission to make changes and your separate approval each time. Your personal to-dos include notes and progress. Also share progressor names and your general task requests, notes and updates. Sending a request or reminder needs permission to make changes and your approval in TSP. For your own Needs filing list, share email subjects, names, dates and suggested sales. Filing or dismissing mail needs a separate approval in TSP."],
    [BUSINESS, "Business administration", "Your organisation’s settings, team, shared templates and wording for automated client emails. Changes to step updates can affect buyers or sellers across many sales. Agency directors also share the team welcome call script, preferred partners, referral fees, private firm notes and incoming business requests. Directors share removed team members, negotiator contact details and whether a photo is set. They can review edits, photo resets, removal and reinstatement. Reinstatement restores file access. Directors can also share billing totals, pending credits and terms status. Owners share pending team invitations. They can review setup emails, cancellation, removal and reinstatement. Extra seats can affect the bill from the moment of invitation. Removing someone releases their assigned sales, tasks and chases. Owners also share client agencies, contacts, rates, sending addresses, invoice totals, status and schedules. Owners can check outgoing requests. Owners also share client signature text and sign-offs. Test emails go to the owner only. Incoming agency introductions can include a message. A decision can email the requesting director. Creating an agency can email a director a setup link. Each change needs separate approval. Owners can also review invoice layout and timing. Turning on a schedule can email clients regularly."],
    [SUPPORT, "Support", "Your organisation’s shared support conversations. Agencies can also share CRM requests. You can also approve a guide rating or send text feedback with your account details to TSP. Share attachment names and sizes. Sharing one file also needs permission to make changes and separate approval in TSP each time."],
  ].filter(([scope]) => data.options?.includes(scope));
  const extras = choices.length ? `<fieldset>
    <legend>Optional access</legend>
    <p class="sub">${data.write ? "Allow reading in the areas you choose. Each change needs your approval in TSP." : "Choose any other areas the assistant can read."}</p>
    ${choices.map(([scope, label, meaning]) => `<label><input type="checkbox" name="option" value="${scope}" autocomplete="off"><span><strong>${label}</strong><br>${meaning}</span></label>`).join("")}
  </fieldset>` : "";
  const actions = `${extras}<div class="actions">
    <button class="btn btn-ghost" type="submit" name="decision" value="deny">Cancel</button>
    <button class="btn btn-primary" type="submit" name="decision" value="allow">Allow access</button>
  </div>`;
  return shell(heading, `
    ${data.staging ? '<div class="staging">STAGING · test environment</div>' : ""}
    <div class="connection">
    <h1>${heading}</h1>
    <p class="id">Signed in as ${esc(data.name)}</p>
    <div class="kv"><div><span class="k">Connecting to</span><span class="v"><bdi>${esc(data.destination)}</bdi></span></div></div>
    <p class="sub">The assistant can read sales you can access, including contact details and correspondence. It can read your TSP bell alerts, including the titles of to-dos without a sale and the names of colleagues involved.</p>
    ${data.write ? '<p class="sub">It can also add notes and change file tasks directly. Actions such as sending an email need your separate approval.</p>'
      : '<p class="sub">It cannot change a sale, request approval or send messages.</p>'}
    <div class="consent">Check the destination. Access continues until it expires or you disconnect. Keep passwords and payment details in TSP.</div>
    ${submit ? `<form method="post" action="/api/mcp/oauth/authorize">
      <input type="hidden" name="grant" value="${esc(submit.grantId)}"/>
      <input type="hidden" name="csrf" value="${esc(submit.csrf)}"/>
      ${actions}</form>` : actions}
    </div>
  `);
}
