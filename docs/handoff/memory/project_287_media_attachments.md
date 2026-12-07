---
name: project_287_media_attachments
description: Critique
metadata: 
  node_type: memory
  type: project
  originSessionId: 5e8fd4dd-6033-4a67-8738-1915762a142b
---

Critique #287: "media docs/voicenotes don't save to the whatsapp tab etc." Audited, then fixed in two arcs. All on `staging`, UNPUSHED as of 2026-11-09.

**WhatsApp media (bridge).** The pipeline WAS built (download → store `whatsapp-media` bucket → render on tab + feed, bridge + Cloud). But prod showed it fragile: live capture ~90% recently, with whole outage windows (e.g. 18–22 Oct) losing nearly all media because media was fire-and-forget while text had a disk-backed retry queue. Fix = give media the same durability:
- Upload-retry queue (`MEDIA_QUEUE_DIR`) + download-retry (3× in-line) — commit `fe8a159b`.
- Download-retry queue (`DOWNLOAD_QUEUE_DIR`, per-connection, proto-encoded msg, 60s, 14d age cap) for downloads that fail even the in-line retries — commit `c2929d02`.
- Endpoint returns `attached` so media isn't orphaned before the message is ingested.
- **Forward-only**: WhatsApp expires media ~2 weeks; old drops are unrecoverable.
- **Needs bridge REDEPLOY on Railway** + `MEDIA_QUEUE_DIR` / `DOWNLOAD_QUEUE_DIR` on the volume (in ELLIS_MANUAL_TODO). Cloud API stays parked (new-number blocker) — everything is on the Baileys bridge.

**Email attachments.** Commit `9daed964`, no schema change (reuses `providerWebhookData` JSON):
- Outbound was DROPPED entirely → now filed as `TransactionDocument` source `"email_sent"` on send-now ([app/actions/compose.ts](app/actions/compose.ts)) + scheduled drain ([lib/email/outboundQueue.ts](lib/email/outboundQueue.ts)), via `lib/integrations/mail/outbound-attachments.ts`.
- Feed marker: both inbound + agent-sent emails stamp `providerWebhookData.attachments` ([{filename,size}]) → paperclip chips in [ActivityTimeline](components/activity/ActivityTimeline.tsx) (comms.ts surfaces it).
- Inbound filter: audio/voice-note mimes added to allow-list.
- **Inline images DELIBERATELY still skipped** (`att.isInline` in [attachments.ts](lib/integrations/mail/attachments.ts)) — signature-logo noise. Do NOT naively "fix" this; needs a size/heuristic gate + founder call.
- Documents tab: `documentSourceLabel()` in [lib/portal-documents.ts](lib/portal-documents.ts) → "Received by email" / "Sent by email" (never show raw `email_sent`, Law 21).

Related: [[project_whatsapp_rebuild_plan]], [[project_whatsapp_integration]], [[feedback_icon_work_commit_isolation]] (ActivityTimeline + ArchivedRoundDrawer carried icon churn, isolated at commit).
