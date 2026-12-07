"use client";

// PreviewRouter — maps the preview route to a page. Keyed by route so each page
// remounts and its blur-cascade entrance (.px-enter / .px-enter-stagger) replays
// on navigation, while the shell chrome (nav + top bar) stays stable and
// continuous. No decorative route transition is forced on top of that. The
// loading scenario shows a skeleton screen instead of a blank flash.

import { useEffect, useRef } from "react";
import { usePreview } from "../state/preview-context";
import { HubPage } from "../pages/HubPage";
import { FilesPage } from "../pages/FilesPage";
import { FilePage } from "../pages/FilePage";
import { RemindersPage } from "../pages/RemindersPage";
import { TodoPage } from "../pages/TodoPage";
import { EnquiriesPage } from "../pages/EnquiriesPage";
import { CompletionsPage } from "../pages/CompletionsPage";
import { CommsPage } from "../pages/CommsPage";
import { AutoEmailsPage } from "../pages/AutoEmailsPage";
import { ChainsPage } from "../pages/ChainsPage";
import { AnalyticsPage } from "../pages/AnalyticsPage";
import { SettingsPage } from "../pages/SettingsPage";
import { NewSalePage } from "../pages/NewSalePage";
import { WhatsNewPage } from "../pages/WhatsNewPage";
import { PartnersPage } from "../pages/PartnersPage";

function LoadingScreen() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="sx-sk" style={{ height: 34, width: 240, borderRadius: 10 }} />
      <div className="pk-grid pk-cols-4">
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="pk-card pad"><div className="sx-sk" style={{ height: 48 }} /></div>)}
      </div>
      <div className="pk-card pad"><div className="sx-sk" style={{ height: 180 }} /></div>
      <div className="pk-grid pk-cols-2">
        <div className="pk-card pad"><div className="sx-sk" style={{ height: 160 }} /></div>
        <div className="pk-card pad"><div className="sx-sk" style={{ height: 160 }} /></div>
      </div>
    </div>
  );
}

export function PreviewRouter() {
  const p = usePreview();
  const topRef = useRef<HTMLDivElement | null>(null);

  // on page change, return the scroll container to the top (intent over
  // unfinished transitions) — but not on in-page state changes.
  useEffect(() => {
    const scroll = topRef.current?.closest(".px-scroll");
    if (scroll) scroll.scrollTo({ top: 0, behavior: "auto" });
  }, [p.route.page, p.route.fileId]);

  const key = `${p.route.page}:${p.route.fileId ?? ""}`;

  return (
    <div ref={topRef} key={key}>
      {p.loading ? <LoadingScreen /> : <Page />}
    </div>
  );
}

function Page() {
  const p = usePreview();
  switch (p.route.page) {
    case "hub": return <HubPage />;
    case "files": return <FilesPage />;
    case "file": return <FilePage />;
    case "reminders": return <RemindersPage />;
    case "todo": return <TodoPage />;
    case "enquiries": return <EnquiriesPage />;
    case "completions": return <CompletionsPage />;
    case "comms": return <CommsPage />;
    case "autoemails": return <AutoEmailsPage />;
    case "chains": return <ChainsPage />;
    case "analytics": return <AnalyticsPage />;
    case "settings": return <SettingsPage />;
    case "newsale": return <NewSalePage />;
    case "whatsnew": return <WhatsNewPage />;
    case "partners": return <PartnersPage />;
    default: return <HubPage />;
  }
}
