"use client";
// TSP Design System — permanent headquarters.
//
// The canonical system we build from the real, shipped app, one reviewed
// decision at a time. This is the "law-in-waiting": once we've been through the
// whole product it becomes the single source of truth, and the forward Liquid
// Glass system (/dev/design-system) — the migration source — is retired.
//
// This file is intentionally thin: the dev-only gate plus the workspace shell.
// The IA, entry architecture and styling live in ./_ds. Durable records live in
// docs/design-system/. The previous uiarc component gallery is preserved as a
// raw source at /dev/components/gallery.
//
// Dev-only: blocks in production, matching the /dev convention (middleware
// excludes /dev; each page self-gates with this NODE_ENV check).

import { notFound } from "next/navigation";
import { Workspace } from "./_ds/Workspace";
import { SafePreviewGuard } from "./_ds/SafePreviewGuard";

export default function DesignSystemHQ() {
  if (process.env.NODE_ENV === "production") notFound();
  // The gallery mounts real production components, some wired to real server
  // actions / APIs. SafePreviewGuard blocks every mutating request in the
  // browser (server actions, mutating /api, external calls) so clicking Save /
  // Delete / Invite / Send / Connect in any preview can never touch real data,
  // regardless of the viewer's auth. See its header for the full rationale.
  return (
    <SafePreviewGuard>
      <Workspace />
    </SafePreviewGuard>
  );
}
