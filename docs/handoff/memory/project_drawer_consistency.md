---
name: project_drawer_consistency
description: Drawer-only consistency pass to align all drawers before Ellis walks them one by one; done = animation + dark; remaining = behavioral + state standardization
metadata: 
  node_type: memory
  type: project
  originSessionId: ee4f86f6-35ae-4a53-9d43-4263841bec50
---

Audit of ALL drawers (drawers only) 2026-09-04 to fix SYSTEMIC issues centrally so Ellis's one-by-one walkthrough only surfaces drawer-specific comments. See [[project_sheets_inspection]] for the overlay Ribbon/dark work this builds on.

Drawers: 4 canonical (`components/ui/Drawer.tsx` consumers: EmailSettingsDrawer, ArchivedRoundDrawer, StampDutyDrawer, EmailDetailDrawer) + 6 bespoke createPortal (ChainDrawer, AddNodeDrawer, IntroCallDrawer, ReconciliationDrawer, AccountDrawer[+MemberManage], ChaseDrawer). ProspectDrawer excluded (command dark). ChaseDrawer = OTHER TAB, don't touch.

**SHIPPED this pass (tsc 0, dev-verified via bench dark screenshots):**
- **Primitive entrance animation was a NO-OP** — `.agent-drawer-in`/`.agent-modal-in` had @keyframes but no rule binding `animation`, so the 4 canonical drawers + ALL primitive modals popped in with no motion (bespoke drawers set `animation` inline so they slid). FIXED in agent-system.css: added `.agent-modal-in`/`.agent-drawer-in { animation: ... 240ms cubic-bezier(0.25,0,0,1) both; }` (same timing as bespoke) + reduced-motion entry. Now everything animates in consistently.
- **Dark hardcodes cleaned**: ReconciliationDrawer (white `<input type=date>` → dark-aware + `colorScheme`; all `rgba(15,23,42,*)` text/borders → `var(--agent-text-*/border-*)` tokens), StampDutyDrawer (price input + ToggleRow white fills → isNight/tokens + colorScheme), AccountDrawer (`#fff` panel → `isNight ? #161d2e : #fff`), ArchivedRoundDrawer (StatusPill hex → semantic tokens; switcher/detached/notification fills → tokens). AddNodeDrawer: added `data-night` (was missing → black labels in dark, now readable).

**SHIPPED batch 2 (behavioral + motion consistency, tsc 0, verified):**
- **Exit animation added to the canonical Drawer primitive** (holds mount ~200ms on close, plays `.agent-drawer-out`) — the 4 canonical drawers now slide OUT like the bespoke ones. Added `.agent-drawer-out` class rule too.
- **Shared hook `lib/agent/use-overlay-chrome.ts`** (`useOverlayChrome(onClose)`: body scroll-lock + Escape→passed-close + focus-restore-on-unmount). Applied to ChainDrawer, AddNodeDrawer, IntroCallDrawer, ReconciliationDrawer, AccountDrawer — removed their duplicated Escape/scroll-lock effects. Fixed Chain/AddNode Escape BUG (was calling raw onClose, skipping their exit animation — now passes doClose). Verified via Playwright: scroll-lock engages on open + releases on close, 0 runtime errors.
- **AccountDrawer** split into gate + inner `AccountDrawerPanel` (it stays mounted while closed via `open={active!==null}`, so hook must only run when open) + backdrop neutralised (warm `rgba(20,14,10,.28)`/2px blur → `rgba(0,0,0,0.35)`/4px, matching `.agent-backdrop-overlay`).

**DELIBERATELY LEFT (Ellis's rule = consistency without changing layout/functionality; these risk it, or are per-drawer):** z-index values (stacking = functionality risk), footer treatments (5 patterns — layout risk), loading/empty/error visual patterns (appearance change), header-icon (only EmailSettings has one). ChaseDrawer (OTHER TAB) still needs: coral band header, Escape, data-night, glass-footer alignment.

**REMAINING systemic items (the audit's full list) — do before/after Ellis walks, his call:**
- **Behavioral consistency (bespoke drawers don't inherit primitive guarantees):** scroll-lock MISSING on 5 of 6 (only AccountDrawer locks); focus-restore MISSING everywhere; Escape inconsistent (Chain/AddNode call onClose raw = skip their own exit anim; ChaseDrawer has NO escape; Reconciliation uses window vs document). Fix via a shared `useDrawerChrome` hook (scroll-lock + escape→animated-close + focus-restore) or migrate migratable ones (AddNode, Reconciliation) to the canonical Drawer.
- **z-index chaos**: 1000 (Chain/AddNode/IntroCall/Chase), 50 (Recon), 120 (Account). No shared scale.
- **Backdrop**: most use `.agent-backdrop-overlay`; Chase hardcodes same values; AccountDrawer uses a DIFFERENT warm-tinted backdrop (rgba(20,14,10,.28)+2px blur+180ms).
- **Footer: 5 different patterns**, none use the glass `Drawer.Footer` default.
- **Exit animation split**: 5 bespoke animate out (agent-drawer-out + closing state, hand-copied 5×, IntroCall patched a bug the others lack); primitive + AccountDrawer just unmount. Decide one convention (add exit to primitive).
- **State patterns**: 3 different plain-text loading treatments (no skeleton anywhere), inconsistent error fallbacks, 3 empty-state implementations of the same visual → shared drawer loading/empty/error helpers.
- **Identity outliers**: ChaseDrawer is the ONLY drawer NOT using the coral band (plain white header, dark X) — needs the band (other tab). Header-icon: only EmailSettings passes an icon → taller header than the rest.
- **Per-drawer (leave for walkthrough):** Chain fork-width scaling, IntroCall 2-page sliding track, Previous-sale switcher pill band, Reconciliation deliberate no-dismiss backdrop, each drawer's content/copy.
