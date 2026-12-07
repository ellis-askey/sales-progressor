---
name: reference_portal_ambient_fallback
description: The portal .portal-ambient background is the fixed Elevra iPhone fallback blend; never accent-tie it
metadata: 
  node_type: memory
  type: reference
  originSessionId: e5cb85e0-9804-4f38-bc09-9e2ef16a95a5
---

`.portal-ambient` in `app/globals.css` is the **static fallback** background for when the WebGL moving/iridescence background can't run (iPhone). It mirrors Elevra's fallback verbatim — `cadence-build-package/cadence-build-package/src/index.css` `--bg-ambient-*` (light theme):

- `radial-gradient(75% 55% at 8% 6%, rgba(255,188,168,0.28), transparent 72%)` — peach
- `radial-gradient(70% 50% at 92% 12%, rgba(196,180,255,0.26), transparent 72%)` — lavender
- `radial-gradient(85% 60% at 50% 96%, rgba(255,208,176,0.30), transparent 75%)` — warm
- `radial-gradient(40% 28% at 50% -4%, rgba(56,225,255,0.16), transparent 70%)` — cyan

It is a **fixed brand blend — do NOT tie it to `--portal-primary`/the accent pick.** I broke this on 2026-08-17 by accent-tying the ambient radials; the light background went from soft peach to a louder saturated orange and Ellis flagged it twice.

Only the **discrete glows** follow the accent (`var(--portal-primary)`): the nav active-icon glow (`PortalShell`) and the exchange hero card halo (`ExchangeBanner` boxShadow). Those are correct to accent-tie. The background wash is not. See [[reference_app_light_look]].
