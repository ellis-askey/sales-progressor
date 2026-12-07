---
name: reference_proposal_page_open_tracking
description: "How to read the open-count for the private investment-proposal page, and how the page/password works"
metadata: 
  node_type: memory
  type: reference
  originSessionId: 338a01ee-60ea-41ad-b43f-94d2d36b9185
---

Password-gated investment proposal ("The Sales Progressor — £15,000 Growth Investment Proposal", from artifact f71f499e) lives at **marketing-site/public/proposal.html** → live at **https://www.thesalesprogressor.co.uk/proposal.html**.

- **Gate:** identical client-side crypto to `public/brief.html` — PBKDF2 (300k, SHA-256) → AES-256-GCM; the proposal HTML is encrypted in the file and `document.write`-rendered after correct password. Content is NOT in the page source without the password.
- **Password:** `growth2026` (changeable only by re-encrypting; it's the AES key, not stored anywhere). Re-gen script pattern: pbkdf2Sync 300000/sha256 → aes-256-gcm, DATA = base64(ciphertext||authTag), swapped into the brief.html template.
- **Open counter:** invisible, fires once per successful unlock via keyless abacus counter. **To tell Ellis the count, run:** `curl -s https://abacus.jasoncameron.dev/get/tsp-proposal-7q3x8m/opens` → `{"value":N}` (or `{"error":"Key not found"}` = 0 opens yet). `/hit/...` is the increment endpoint in the page; `/get/...` reads without incrementing.
- Lightweight third-party (hobby service, and the counter key is discoverable in page source so it's tamperable) — a durable first-party Vercel-KV version was offered as an upgrade if Ellis wants it.
