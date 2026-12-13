// Support messenger (Business OS Batch 5, M2) — route-scoped PWA manifest.
//
// Served at /command/support/manifest and linked ONLY from the support page's
// metadata (never the global layout), so Add to Home Screen from
// /command/support installs a standalone "TSP Support" app scoped to the
// support workspace (doc 07 §5). Static, contains no user data, and is
// fetched credential-less by the browser's manifest loader — hence no auth
// here and the exact-path middleware exemption. The icon reuses the existing
// /app-icon.png (the same asset public/manifest.json uses) — no new binary
// assets. In-repo precedent for a second, route-scoped manifest: the portal's
// per-token manifest route.

const MANIFEST = {
  name: "TSP Support",
  short_name: "Support",
  start_url: "/command/support",
  scope: "/command/support",
  display: "standalone",
  background_color: "#0a0a0a",
  theme_color: "#0a0a0a",
  icons: [
    {
      src: "/app-icon.png",
      sizes: "1254x1254",
      type: "image/png",
      purpose: "any",
    },
  ],
};

export function GET() {
  return new Response(JSON.stringify(MANIFEST), {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
