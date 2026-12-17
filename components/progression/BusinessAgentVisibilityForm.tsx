"use client";

// components/progression/BusinessAgentVisibilityForm.tsx
//
// The "Time on file" visibility card on the owner's Business settings tab.
// Controls whether the agencies this business progresses for can see the
// "Time on file" effort figure in the file sidebar. Default on. When off, the
// read-time gate in SidebarPanel withholds the figure from those agencies'
// agents (never sent to their browser); the business's own team + TSP keep
// seeing it, and the underlying time tracking is unchanged. Owner-gated
// server-side by setBusinessShowTimeOnFileToAgentsAction.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Timer } from "@/components/icons/ph";
import { AccountCard } from "@/components/account/chrome/AccountCard";
import { LiquidToggle } from "@/components/ui/LiquidToggle";
import { useClientToast, useBusinessGlass } from "./ClientFeedback";
import { ClientSetting, SettingSwitch, useSettingSave } from "./ClientSetting";
import { setBusinessShowTimeOnFileToAgentsAction } from "@/app/actions/progression-clients";

const DETAIL =
  "When on, the agencies you progress for can see how long each sale has been worked. Turn it off to keep that to your own team — you, your team and TSP still see it everywhere.";

export function BusinessAgentVisibilityForm({
  demo = false,
  initialShowTimeOnFileToAgents,
}: {
  demo?: boolean;
  initialShowTimeOnFileToAgents: boolean;
}) {
  const glass = useBusinessGlass();
  const settings = useSettingSave(demo);
  const { toast } = useClientToast();
  const router = useRouter();
  const [show, setShow] = useState(initialShowTimeOnFileToAgents);
  const [saving, setSaving] = useState(false);

  const dirty = show !== initialShowTimeOnFileToAgents;
  const disabledSave = saving || !dirty;

  if (glass || demo) {
    return (
      <ClientSetting
        title="Time on file"
        busy={saving}
        disabled={disabledSave}
        submit={async () => {
          if (saving) return;
          setSaving(true);
          const ok = await settings.save(() => setBusinessShowTimeOnFileToAgentsAction(show), "Visibility saved");
          setSaving(false);
          if (ok && !demo) router.refresh();
        }}
      >
        <SettingSwitch
          label="Show time on file to agents"
          detail={DETAIL}
          checked={show}
          disabled={saving}
          onChange={(next) => setShow(next)}
        />
        {settings.notice}
      </ClientSetting>
    );
  }

  async function handleSave() {
    setSaving(true);
    const res = await setBusinessShowTimeOnFileToAgentsAction(show);
    setSaving(false);
    if (res.ok) {
      toast.success("Visibility saved");
      router.refresh();
    } else {
      toast.error(res.error);
    }
  }

  return (
    <AccountCard
      icon={<Timer size={20} weight="bold" />}
      title="Time on file"
      subtitle="Choose whether the agencies you progress for can see how long each sale has been worked."
      headerAction={
        <button
          type="button"
          onClick={handleSave}
          disabled={disabledSave}
          className="account-btn-primary"
          style={{ padding: "9px 18px", fontSize: 13, fontWeight: 500, cursor: disabledSave ? "default" : "pointer" }}
        >
          {saving ? "Saving…" : "Save changes"}
        </button>
      }
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: "#111827" }}>Show time on file to agents</div>
          <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#6b7280", lineHeight: 1.5 }}>{DETAIL}</p>
        </div>
        <LiquidToggle checked={show} disabled={saving} onChange={() => setShow((v) => !v)} aria-label="Show time on file to agents" />
      </div>
    </AccountCard>
  );
}
