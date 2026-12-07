---
name: project_whatsapp_group_per_side
description: WhatsApp group drawer rebuilt — separate seller/buyer groups + un-scary UX; committed 08eb3ff6 staging
metadata: 
  node_type: memory
  type: project
  originSessionId: c5a5c3b0-cc0e-473f-ae77-514ae360b8bd
---

Rebuilt the file **WhatsApp-group drawer** (`components/contacts/WhatsappGroupModal.tsx`, opened by `WhatsAppGroupControl` on the OverviewPanel People card) after Ellis found it alarming (feared clicking would auto-create a group / blast everyone, and that buyer+seller shared one group).

**Committed `08eb3ff6` on `staging` — ask before push.** Migration `20261110140000` applied to staging via session-mode pooler; prod runs it on deploy (`vercel-db-deploy.mjs` → `migrate deploy`).

**Model change — SEPARATE groups per side.** Was one `whatsappGroupInviteUrl` per sale (buyer+seller mixed). Now two columns on PropertyTransaction: `whatsappSellerGroupUrl` + `whatsappBuyerGroupUrl` (old column kept, backfilled into seller). Seller group lists only vendors, buyer group only purchasers — the two sides can never be mixed by accident. Relist clears buyer+legacy, keeps seller (seller unchanged across relist). Actions `set/removeWhatsappGroupInviteUrlAction` are now **side-aware** (take `"seller"|"buyer"`).

**The feature was always manual** — no WhatsApp API. "Send invite" = `window.open('https://wa.me/<num>?text=...')` (opens a pre-typed 1:1 message; human still presses send). Group is created by the human in WhatsApp; TSP only stores the pasted `chat.whatsapp.com/...` link. Redesign makes this obvious: create-stage teaches "make the group with just you, clients join by link"; invite-stage has a green reassurance banner + per-person **Invited ✓** ticks (session-local only — we can't know who actually joined). Header dropped the WHATSAPP eyebrow + icon backer.

**Throwaway prototype** at `/dev/whatsapp-group-v2` (untracked, NOT committed) — has a model toggle (per-side vs one-group) + light/dark. See [[project_whatsapp_rebuild_plan]], [[feedback_no_auto_push]], [[feedback_dev_preview_before_approval]].
