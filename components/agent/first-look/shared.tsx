import { createContext, useRef, useContext, useState } from "react";
import {
  useShellFeedback,
  type FeedbackHandle,
} from "@/components/layout/futureglass/shell-feedback";
import type { ReactNode } from "react";
export const homes = [
  [
    "14 Maple Court",
    "Pinner, HA5 3QP",
    "Sarah Blake",
    "SB",
    "Mortgage offer",
  ],
  [
    "8 Harbour View",
    "Maldon, CM9 5HA",
    "Rupert Todd",
    "RT",
    "Draft contract pack",
  ],
  [
    "Rose Cottage",
    "Dedham, CO7 6AD",
    "James Fisher",
    "JF",
    "Search results",
  ],
];
export function Main({
  children,
  run,
  disabled = false,
}: {
  children: ReactNode;
  run?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type={run ? "button" : "submit"}
      className="agent-btn agent-btn-primary agent-btn-sm fl-main"
      disabled={disabled}
      onClick={run}
    >
      {children}
    </button>
  );
}
export function Home({ index }: { index: number }) {
  const [line, town] = homes[index];
  return (
    <div className="fl-row">
      <img
        className="fl-photo"
        alt=""
        src={"/dev/workspace-lab/house-" + ["a", "b", "c"][index] + ".jpg"}
      />
      <div>
        <strong>{line}</strong>
        <small>{town}</small>
      </div>
    </div>
  );
}

const Latest = createContext<{ current: FeedbackHandle | null }>({
  current: null,
});
export function NoticeScope({ children }: { children: ReactNode }) {
  const current = useRef<FeedbackHandle | null>(null);
  return <Latest.Provider value={current}>{children}</Latest.Provider>;
}
export function useNotice() {
  const { publish } = useShellFeedback();
  const last = useContext(Latest);
  return (title?: string, undo?: () => void) => {
    last.current?.remove();
    last.current = null;
    if (!title) return;
    const h: FeedbackHandle = publish({
      kind: "success",
      channel: "first-look",
      title,
      actions: undo
        ? [
            {
              label: "Undo",
              run: () => {
                h.remove();
                undo();
              },
            },
          ]
        : undefined,
      onUndoTimeout: undo ? () => h.remove() : undefined,
    });
    last.current = h;
  };
}
type Receipts = Record<number, string>;
const Scenario = createContext<{
  dates: Receipts;
  set: (index: number, date: string) => void;
}>({ dates: {}, set: () => {} });
export function ScenarioScope({ children }: { children: ReactNode }) {
  const [dates, save] = useState<Receipts>({});
  return (
    <Scenario.Provider
      value={{
        dates,
        set: (index, date) => save((prev) => ({ ...prev, [index]: date })),
      }}
    >
      {children}
    </Scenario.Provider>
  );
}
export function useReceipt(index: number) {
  const { dates, set } = useContext(Scenario);
  return [dates[index] || "", (date: string) => set(index, date)] as const;
}
export function useReceipts() {
  return useContext(Scenario).dates;
}
