"use client";

import { Plus } from "@phosphor-icons/react";
import { useState } from "react";
import { AgentBellButton } from "@/components/layout/AgentBell";
import { TopBarActionButton, TopBarRefreshButton } from "@/components/layout/futureglass/FutureGlassTopBar";

export function RefreshSpecimen() {
  const [refreshing, setRefreshing] = useState(false);
  function previewRefresh() {
    setRefreshing(true);
    window.setTimeout(() => setRefreshing(false), 1400);
  }

  return <div>
    <TopBarRefreshButton refreshing={refreshing} onRefresh={previewRefresh} />
    <p className="text-xs" role="status">{refreshing ? "Refreshing" : "Ready"}</p>
  </div>;
}

export function NotificationsSpecimen() {
  const [count, setCount] = useState(2);
  const triggerClassName = "agent-icon-btn agent-icon-btn-md fgsh-tbx-refresh";
  return <div className="flex flex-wrap gap-4">
    <div><p className="text-xs">No unread updates</p><AgentBellButton count={0} onClick={() => setCount(2)} triggerClassName={triggerClassName} /></div>
    <div><p className="text-xs">{count ? "Unread updates" : "Updates read"}</p><AgentBellButton count={count} onClick={() => setCount(0)} triggerClassName={triggerClassName} /></div>
  </div>;
}

export function NewSaleSpecimen() {
  const [activated, setActivated] = useState(false);
  return <div>
    <TopBarActionButton label="New sale" Icon={Plus} onAction={() => setActivated(true)} />
    {activated && <p className="text-xs" role="status">Opens the new sale form in the app.</p>}
  </div>;
}
