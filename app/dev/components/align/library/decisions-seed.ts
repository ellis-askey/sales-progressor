// decisions-seed.ts — a dated snapshot of the Future Glass approval decisions +
// notes, captured from the authorised account's saved record on 2026-12-06.
//
// Why this exists: the approval decisions live per-account in the production
// database. On local (which points at the staging DB) that record is absent, so
// the Approved library would show no statuses and none of the review notes. This
// seed is the FALLBACK used only when the live DB has no record for an item, so
// local review reflects exactly what was decided and written. A live DB value
// always overrides the seed (see ApprovedLibrary). Verbatim notes — not edited.

export type SeedDecision = { status: "approved" | "refine" | "deferred"; note?: string };

export const DECISIONS_SEED: Record<string, SeedDecision> = {
  typography: { status: "approved" },
  spacing: { status: "approved" },
  colour: { status: "approved" },
  materials: { status: "approved", note: "20 Container frame The standard surface every tile here sits in: a standalone component (Tile.tsx) skinned with our --agent tokens, so it follows this toggle. Bespoke to this showroom, not a card-lab surface.  21 Container hero Same material, more presence: brighter, a crisp top sheen and a deeper lift. For the focal card on a page.  22 Container inset The inset surface recessed inside a standard card: a sunken well with an inner shadow, the way it's used for nested content or input areas. Make sure these are there (replace if these are duplicates or different, keep expressive glass" },
  iconography: { status: "approved" },
  motion: { status: "approved" },
  buttons: { status: "approved" },
  inputs: { status: "refine", note: "Almost perfect, except error seems a tad too far from the input (and also, idk if that's red on select or orange - i'm actually Do this: /* Hover */ box-shadow: 0 1px 2px rgba(0, 0, 0, 0.03),             0 3px 8px rgba(0, 0, 0, 0.05);  /* Selected / Focused */ box-shadow: 0 2px 4px rgba(0, 0, 0, 0.04),             0 5px 12px rgba(0, 0, 0, 0.07);  /* Transition */ transition: box-shadow 180ms cubic-bezier(0.2, 0.8, 0.2, 1),             border-color 150ms ease;" },
  selection: { status: "refine", note: "I want this checkbox but also the one from /components - i will deciade as i go" },
  "status-pills": { status: "approved" },
  progress: { status: "refine", note: "I need to see the animation but approve it so long as it moves with the animation from the auth page (steps 1-2)" },
  "cards-rows": { status: "refine", note: "This is their primary colour yeah,, not hardcoded orange" },
  accordions: { status: "approved", note: "Replace this with 07 · Accordions Accordions) or /futureglass with approved tyophrahy" },
  tables: { status: "approved", note: "08 · Table & data - this is this, either save both or variation so we also get to keep the collumn filtering and selecting" },
  "menus-tooltips": { status: "approved" },
  drawers: { status: "approved", note: "Take any drawers/dialogs that are suitable to go in here from /futureglass" },
  feedback: { status: "refine", note: "better ones on /glassfuture - use them, and also the ones that save in the top nav bar we did (save all toasts from glass/future i'll decide which are applied in app later" },
  loading: { status: "approved" },
  "empty-error": { status: "approved" },
  navigation: { status: "approved", note: "approved though i'll perfecti n app" },
  specialist: { status: "approved", note: "Take all from /glassfuture and save here, i'll choose which are applied in app" },
  "comp-property-card": { status: "approved" },
  "comp-feed": { status: "approved", note: "Approved as is but make the content central (so that way if i add a header or something above they'll be equal on the circle" },
  "comp-list-toolbar": { status: "approved", note: "Take any and all things like this from /futureglass" },
  "comp-stats": { status: "approved" },
  "comp-form": { status: "refine", note: "Take our one from /components, match the radius, apply like the hover/select from this and you're done (basically this input but make sure we keep the animation when it bcomes the header and don't have a white box behind the text when it is the header like you did in here" },
  "comp-heading": { status: "approved" },
};
