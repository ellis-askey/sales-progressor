"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import { useTransition, useState, useRef, useEffect, Suspense } from "react";
import { signOut } from "next-auth/react";
import { saveCommandPreferencesAction } from "@/app/actions/command-preferences";
import { ThoughtQuickCapture } from "@/components/command/content/ThoughtQuickCapture";
import type { CommandMode } from "@/lib/command/scope";
import { ChevronDown, Check, Menu } from "lucide-react";
import { WORKSPACE_NAV } from "./workspace-nav";
import { CommandRadioGroup } from "./CommandRadioGroup";

interface Agency { id: string; name: string; modeProfile: string; }

// Phase 3 perceived-performance (2026-09-18, PERF-19): the Command Centre
// deliberately has no route-level loading files — the previous page stays
// on screen while the next renders. This spinner, visible only while THIS
// link's destination is rendering, is the navigation acknowledgement in
// that window. Must render inside the Link (useLinkStatus reads the
// enclosing Link's state). Command visual system: blue accent, no glass.
function CommandLinkPending() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      aria-hidden
      className="w-3 h-3 flex-shrink-0 rounded-full border-2 border-[#2563eb] border-r-transparent animate-spin"
    />
  );
}

// Navigation now lives in ./workspace-nav (WORKSPACE_NAV) — the eight-section
// Admin & Founder Workspace structure. Routes are unchanged; this is grouping
// only. See docs/active/admin-workspace/00-AUDIT-AND-ARCHITECTURE.md §B.

// ── Scope filters (needs useSearchParams → must be wrapped in Suspense) ──────

function ScopeFilters({
  agencies,
  savedMode,
  savedAgencyIds,
}: {
  agencies: Agency[];
  savedMode: CommandMode;
  savedAgencyIds: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [saving, startSaving] = useTransition();
  const [open, setOpen] = useState(false);
  const dropRef = useRef<HTMLDivElement>(null);

  const currentMode = (searchParams.get("mode") ?? "all") as CommandMode;
  const currentAgencyStr = searchParams.get("agency") ?? "";
  const currentAgencyIds = currentAgencyStr ? currentAgencyStr.split(",").filter(Boolean) : [];

  const isDefault =
    currentMode === savedMode &&
    JSON.stringify([...currentAgencyIds].sort()) === JSON.stringify([...savedAgencyIds].sort());

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (dropRef.current && !dropRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  function navigate(mode: CommandMode, agencyIds: string[]) {
    const p = new URLSearchParams(searchParams.toString());
    if (mode !== "all") p.set("mode", mode); else p.delete("mode");
    if (agencyIds.length > 0) p.set("agency", agencyIds.join(",")); else p.delete("agency");
    router.push(`${pathname}?${p.toString()}`);
  }

  function toggleAgency(id: string) {
    const next = currentAgencyIds.includes(id)
      ? currentAgencyIds.filter((a) => a !== id)
      : [...currentAgencyIds, id];
    navigate(currentMode, next);
  }

  const selectedNames = agencies
    .filter((a) => currentAgencyIds.includes(a.id))
    .map((a) => a.name);

  function modeLabel(m: "self_progressed" | "progressor_managed" | "mixed" | string) {
    if (m === "self_progressed") return "self";
    if (m === "progressor_managed") return "prog";
    return "mix";
  }

  return (
    <div className="px-3 py-3 border-b border-[#1f1f1f]">
      <p className="text-[9px] font-bold text-[#404040] uppercase tracking-widest mb-2">Scope</p>

      {/* Business-type lens */}
      <div className="mb-2.5">
        <CommandRadioGroup
          label="Business type"
          value={currentMode}
          onChange={(m) => navigate(m as CommandMode, currentAgencyIds)}
          options={[
            { value: "all", label: "Show all" },
            { value: "agents", label: "Estate Agents" },
            { value: "external", label: "Sales Prog Companies" },
          ]}
        />
      </div>

      {/* Agency multi-select */}
      {agencies.length > 0 && (
        <div className="relative mb-2" ref={dropRef}>
          <button
            onClick={() => setOpen((o) => !o)}
            className={`w-full text-[11px] px-2.5 py-1.5 rounded-md flex items-center justify-between transition-colors border ${
              currentAgencyIds.length > 0
                ? "bg-[#1d2d50] text-[#93c5fd] border-[#2563eb]/40"
                : "bg-[#1a1a1a] text-[#525252] border-[#262626] hover:text-[#a3a3a3]"
            }`}
          >
            <span className="truncate">
              {currentAgencyIds.length === 0
                ? "All agencies"
                : currentAgencyIds.length === 1
                ? selectedNames[0]
                : `${currentAgencyIds.length} agencies`}
            </span>
            <ChevronDown className="w-3 h-3 flex-shrink-0 ml-1 opacity-50" />
          </button>

          {open && (
            <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-[#1a1a1a] border border-[#262626] rounded-md shadow-2xl max-h-52 overflow-y-auto">
              {agencies.map((a) => (
                <button
                  key={a.id}
                  onClick={() => toggleAgency(a.id)}
                  className="w-full text-left text-[11px] px-2.5 py-1.5 flex items-center gap-2 hover:bg-[#262626] transition-colors"
                >
                  <span
                    className={`w-3.5 h-3.5 rounded border flex-shrink-0 flex items-center justify-center ${
                      currentAgencyIds.includes(a.id)
                        ? "bg-[#2563eb] border-[#2563eb]"
                        : "border-[#404040]"
                    }`}
                  >
                    {currentAgencyIds.includes(a.id) && (
                      <Check className="w-2 h-2 text-white" />
                    )}
                  </span>
                  <span className="truncate text-[#d4d4d4]">{a.name}</span>
                  <span className="ml-auto text-[10px] text-[#525252] flex-shrink-0">
                    {modeLabel(a.modeProfile)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Reset / save row */}
      {(currentMode !== "all" || currentAgencyIds.length > 0) && (
        <div className="flex items-center justify-between">
          <button
            onClick={() => {
              const p = new URLSearchParams(searchParams.toString());
              p.delete("mode");
              p.delete("agency");
              router.push(`${pathname}?${p.toString()}`);
            }}
            className="text-[10px] text-[#525252] hover:text-[#a3a3a3] transition-colors"
          >
            Reset
          </button>
          {!isDefault ? (
            <button
              disabled={saving}
              onClick={() =>
                startSaving(() =>
                  saveCommandPreferencesAction(currentMode, currentAgencyIds),
                )
              }
              className="text-[10px] text-[#525252] hover:text-[#a3a3a3] transition-colors disabled:opacity-40"
            >
              {saving ? "Saving…" : "Save default"}
            </button>
          ) : (
            <span className="text-[10px] text-[#404040]">default</span>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sidebar ───────────────────────────────────────────────────────────────────

export function CommandSidebar({
  agencies,
  savedMode,
  savedAgencyIds,
  adminEmail,
  showBackToAdmin = false,
}: {
  agencies: Agency[];
  savedMode: CommandMode;
  savedAgencyIds: string[];
  adminEmail: string;
  showBackToAdmin?: boolean;
}) {
  const pathname = usePathname();
  // Below lg (1024) the sidebar is an off-canvas drawer behind a Menu button —
  // an icon rail would lose the scope filters, so the full panel slides in
  // instead (responsive programme Phase 2, audit F1). Closes on navigation.
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  return (
    <>
      {/* Drawer toggle — fixed top-left, below lg only */}
      <button
        onClick={() => setMobileOpen(true)}
        className="lg:hidden fixed top-3 left-3 z-40 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#1a1a1a] border border-[#262626] text-[#a3a3a3] hover:text-[#d4d4d4] text-[11px] font-semibold transition-colors"
        aria-label="Open navigation"
        aria-expanded={mobileOpen}
      >
        <Menu className="w-3.5 h-3.5" strokeWidth={1.75} />
        Menu
      </button>

      {/* Backdrop */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/60"
          onClick={() => setMobileOpen(false)}
          aria-hidden
        />
      )}

    <aside className={`w-[220px] flex-shrink-0 flex flex-col h-screen bg-[#111111] border-r border-[#1f1f1f] overflow-y-auto fixed inset-y-0 left-0 z-50 transition-transform duration-200 lg:static lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
      {/* Header */}
      <div className="px-4 pt-5 pb-4 border-b border-[#1f1f1f]">
        {showBackToAdmin && (
          <Link
            href="/agent/hub"
            className="inline-flex items-center gap-1 text-[10px] text-[#525252] hover:text-[#a3a3a3] transition-colors mb-2"
          >
            ← Back to app
          </Link>
        )}
        <div className="flex items-center gap-2 mb-0.5">
          <span className="w-2 h-2 rounded-full bg-[#2563eb] flex-shrink-0" />
          <span className="text-[13px] font-semibold text-[#fafafa] tracking-tight leading-none">
            Command Centre
          </span>
        </div>
        <p className="text-[10px] text-[#404040] pl-4 mt-0.5">Platform intelligence</p>
      </div>

      {/* Scope filters */}
      <Suspense fallback={<div className="h-[76px] border-b border-[#1f1f1f]" />}>
        <ScopeFilters
          agencies={agencies}
          savedMode={savedMode}
          savedAgencyIds={savedAgencyIds}
        />
      </Suspense>

      {/* Navigation */}
      <nav className="flex-1 py-3 px-2 space-y-5 overflow-y-auto">
        {WORKSPACE_NAV.map((section) => (
          <div key={section.id}>
            <p className="text-[9px] font-bold text-[#404040] uppercase tracking-widest px-2 mb-1">
              {section.label}
            </p>
            {section.items.map(({ href, label, Icon, soon, exact }) => {
              const isActive = exact
                ? pathname === href
                : pathname === href || pathname.startsWith(href + "/");
              return (
                <Link
                  key={href}
                  href={href}
                  className={`relative flex items-center gap-2.5 px-2 py-1.5 rounded-md transition-colors ${
                    isActive
                      ? "bg-[#1d2d50] text-[#2563eb]"
                      : soon
                      ? "text-[#3a3a3a] hover:text-[#525252]"
                      : "text-[#737373] hover:text-[#d4d4d4] hover:bg-[#1a1a1a]"
                  }`}
                >
                  {isActive && (
                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-0.5 h-4 rounded-r-full bg-[#2563eb]" />
                  )}
                  <Icon className="w-[15px] h-[15px] flex-shrink-0" strokeWidth={1.75} />
                  <span className="flex-1 text-[13px] font-medium">{label}</span>
                  <CommandLinkPending />
                  {soon && (
                    <span className="text-[9px] font-semibold text-[#3a3a3a] bg-[#1a1a1a] px-1.5 py-0.5 rounded uppercase tracking-wide">
                      soon
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Global thought capture — available on every Command Centre page */}
      <div className="py-2.5 border-t border-[#1f1f1f] flex-shrink-0">
        <ThoughtQuickCapture />
      </div>

      {/* Footer */}
      <div className="px-3 py-3 border-t border-[#1f1f1f] flex-shrink-0">
        <p className="text-[10px] text-[#404040] truncate mb-1.5" title={adminEmail}>{adminEmail}</p>
        <button
          onClick={async () => {
            // Support M2 privacy: best-effort unsubscribe this device from
            // support push BEFORE signing out, so a signed-out (or handed-
            // over) device stops receiving customer-name notifications.
            // Scoped to /command and fully swallowed — sign-out itself must
            // never be blocked by push cleanup.
            if (window.location.pathname.startsWith("/command")) {
              try {
                if ("serviceWorker" in navigator) {
                  const reg = await navigator.serviceWorker.getRegistration("/command/support");
                  const sub = await reg?.pushManager.getSubscription();
                  if (sub) {
                    await fetch("/api/command/support/push", {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ endpoint: sub.endpoint }),
                    }).catch(() => {});
                    await sub.unsubscribe();
                  }
                }
              } catch {
                // Best-effort only.
              }
            }
            signOut({ callbackUrl: "/login" });
          }}
          className="text-[11px] text-[#2e2e2e] hover:text-[#525252] transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
    </>
  );
}
