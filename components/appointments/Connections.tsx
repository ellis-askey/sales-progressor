"use client";
import { useState } from "react";
import { saveConnections } from "@/app/actions/appointments";
import type { Accounts } from "@/lib/services/appointments/calendar";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { ProviderSettings, ProviderEditor } from "./Settings";

type Provider = Accounts[number]["provider"];
const labels = {
  outlook: ["Outlook", "Microsoft Teams"],
  google: ["Google Calendar", "Google Meet"],
  zoom: ["", "Zoom"],
};
export function AppointmentConnections({ initial }: { initial: Accounts }) {
  const feedback = useShellFeedback();
  const [items, set] = useState(initial);
  const [editor, open] = useState("");
  const [saving, wait] = useState(false);
  const names = (list: Accounts) =>
    list.flatMap(({ provider, selection: s }) =>
      [s.calendar ? labels[provider][0] : "", s.video ? labels[provider][1] : ""].filter(Boolean),
    );
  const accounts = names(items);
  const errors = names(items.filter((x) => x.state === "expired"));
  const calendars = items
    .filter((x) => x.provider !== "zoom")
    .flatMap(({ provider: p, selection: s }) =>
      (["primary", "shared"] as const).map((key) => ({
        id: p + "-" + key,
        name: labels[p][0] + (key === "primary" ? " · Work" : " · Shared"),
        provider: labels[p][0],
        checked: s.read.includes(key),
        writable: key === "primary",
      })),
    );
  const destination = items.find((x) => x.selection.destination)?.provider;
  const video = items.find((x) => x.selection.automatic)?.provider;
  const selected = items.find((x) => labels[x.provider].includes(editor));
  async function update(
    patch: { destination?: string; meeting?: string },
    choice?: { read: string[]; write: boolean; auto: boolean },
    remove = false,
  ) {
    if (saving) return;
    wait(true);
    const payload = items.map(({ provider: p, version, selection }) => {
      const s = { ...selection };
      if (p === selected?.provider) {
        if (editor === labels[p][0]) {
          s.calendar = !remove;
          s.read = remove
            ? []
            : (["primary", "shared"] as const).filter((key) => choice?.read.includes(p + "-" + key));
          s.destination = !remove && !!choice?.write;
        } else {
          s.video = !remove;
          s.automatic = !remove && !!choice?.auto;
        }
      } else {
        if (choice?.write) s.destination = false;
        if (choice?.auto) s.automatic = false;
      }
      if (patch.destination !== undefined) s.destination = patch.destination === p + "-primary";
      if (patch.meeting !== undefined) s.automatic = patch.meeting === labels[p][1];
      if (s.destination && !s.read.includes("primary")) s.read = [...s.read, "primary"];
      return {
        provider: p,
        version,
        selection: s,
        reconnect: p === selected?.provider && errors.includes(editor),
      };
    });
    try {
      const result = await saveConnections(payload);
      if (!result.value) throw new Error();
      set(result.value);
      open("");
    } catch {
      feedback.error("Couldn’t save connection", "Reopen Connections and try again.");
    } finally {
      wait(false);
    }
  }
  const props = {
    accounts,
    errors,
    calendars,
    destination: destination ? destination + "-primary" : "",
    meeting: video ? labels[video][1] : "",
    onChange: update,
    onOpen: open,
  };
  return (
    <div inert={saving} aria-busy={saving}>
      <ProviderSettings kind="calendar" {...props} />
      <ProviderSettings kind="video" {...props} />
      {selected && (
        <ProviderEditor
          key={editor}
          name={editor}
          mode={errors.includes(editor) ? "Reconnect" : accounts.includes(editor) ? "Manage" : "Connect"}
          calendars={calendars.filter((c) => c.provider === editor)}
          account="Simulated account"
          identity={editor}
          automatic={video === selected.provider && editor === labels[selected.provider][1]}
          saveHere={destination === selected.provider && editor === labels[selected.provider][0]}
          onApply={(choice: Parameters<typeof update>[1]) => update({}, choice)}
          onDisconnect={() => update({}, undefined, true)}
          onClose={() => open("")}
        />
      )}
    </div>
  );
}
