"use client";
import { useState, useEffect } from "react";
import { saveConnections, connectAppointmentAccount } from "@/app/actions/appointments";
import type { Accounts } from "@/lib/services/appointments/calendar";
import { useShellFeedback } from "@/components/layout/futureglass/shell-feedback";
import { ProviderSettings, ProviderEditor } from "./Settings";

type Provider = Accounts[number]["provider"];
const labels = {
  outlook: ["Outlook", "Microsoft Teams"],
  google: ["Google Calendar", "Google Meet"],
  zoom: ["", "Zoom"],
};
export function AppointmentConnections({ initial, live = false }: { initial: Accounts; live?: boolean }) {
  const feedback = useShellFeedback();
  useEffect(() => {
    const url = new URL(location.href);
    const result = url.searchParams.get("appointmentAccount");
    if (!live || !result) return;
    url.searchParams.delete("appointmentAccount");
    history.replaceState(history.state, "", url);
    if (result === "error") feedback.error("Couldn’t connect account", "Check permissions and try again.");
    else if (Object.hasOwn(labels, result)) {
      const p = result as Provider;
      const selection = initial.find((i) => i.provider === p)?.selection;
      open(labels[p][selection?.calendar ? 0 : 1]);
    }
  }, [live, initial, feedback]);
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
    .flatMap(({ provider: p, selection: s, identity }) =>
      (live
        ? identity?.calendars || []
        : ["primary", "shared"].map((key) => ({ key, name: key === "primary" ? "Work" : "Shared" }))
      ).map(({ key, name }) => ({
        id: p + "-" + key,
        name: labels[p][0] + " · " + name,
        provider: labels[p][0],
        checked: s.read.includes(key),
        writable: key === "primary",
      })),
    );
  const destination = items.find((x) => x.selection.destination)?.provider;
  const video = items.find((x) => x.selection.automatic)?.provider;
  const selected = editor ? items.find((x) => labels[x.provider].includes(editor)) : undefined;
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
            : calendars
                .filter((c) => c.provider === editor && choice?.read.includes(c.id))
                .map((c) => c.id.slice(p.length + 1));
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
    onOpen: async (name: string) => {
      const item = items.find((i) => labels[i.provider].includes(name));
      if (!live || !item || item.state === "ready") {
        open(name);
        return;
      }
      if (saving) return;
      wait(true);
      try {
        const url = await connectAppointmentAccount(
          item.provider,
          item.version,
          name === labels[item.provider][1],
        );
        if (!url) throw Error();
        location.assign(url);
      } catch {
        feedback.error("Can’t connect " + name, "Check that this account is set up for testing.");
        wait(false);
      }
    },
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
          account={selected.identity?.email || (live ? "Connected account" : "Simulated account")}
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
