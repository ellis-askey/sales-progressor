---
name: project_whatsapp_integration
description: WhatsApp auto-capture bridge — LIVE on Railway prod 2026-09-15 (internal number linked); app side deployed; final agent-facing go-live in progress
metadata: 
  node_type: memory
  type: project
  originSessionId: e3298f13-6b56-4dcd-95a3-f2c20a39c083
---

Auto-capture WhatsApp group chats ("Sale of …" / "Purchase of …") onto property files via a **Baileys linked-device bridge** (passive listener, read-only). Architecture: separate service in `whatsapp-bridge/` (deployed to Railway, NOT part of the Vercel app, excluded from its tsc build) → POSTs normalised messages to `/api/integrations/whatsapp/ingest` (Bearer `WHATSAPP_BRIDGE_SECRET`). App drives pairing via `WHATSAPP_BRIDGE_URL` control endpoints (`/connections/:id/pair|status|qr|disconnect`).

**State 2026-09-15:** All code on `origin/master` (app side + bridge). Bridge is LIVE and healthy on Railway service `sales-progressor` at `https://sales-progressor-production.up.railway.app` (auto-deploys on push to master; Volume-backed AUTH_DIR/QUEUE_DIR so sessions survive redeploys). Verified: `/health` ok, internal number `+447508862929` linked (`connection:"open"`, actively receiving), bridge secret `WHATSAPP_BRIDGE_SECRET` valid, `PWA_INGEST_URL` = prod ingest. Vercel prod has `WHATSAPP_BRIDGE_URL` + `WHATSAPP_BRIDGE_SECRET` set (since Aug 22) → so prod is switched on (the "not switched on yet" agents saw was localhost:3001, which has no WhatsApp env).

**Gates:** `isBridgeConfigured()` (WHATSAPP_BRIDGE_URL+SECRET) switches the agent connect UI on; per-agency `whatsAppCaptureEnabled` (Command Centre → Agencies → WhatsApp) is the capture kill switch (defaults on). Agent links via Account → Connections → WhatsApp → consent → scan QR.

**Deploy gotcha:** bridge runs via `tsx` (a devDependency) so a Railway service needs `NPM_CONFIG_PRODUCTION=false` (or move tsx to deps) or boot fails. Do NOT set a separate `BRIDGE_CONTROL_SECRET` — it must equal `WHATSAPP_BRIDGE_SECRET` (the app only knows that one). Runbook in docs/active/ELLIS_MANUAL_TODO.md. Unofficial connection = small risk to the number (disclosed in consent copy + policies). See [[reference_agency_sender_policy]].
