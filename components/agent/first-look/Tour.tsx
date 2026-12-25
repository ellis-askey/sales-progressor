"use client";
import { useState, useRef } from "react";
import {
  CaretLeft,
  CaretRight,
  ArrowCounterClockwise,
} from "@phosphor-icons/react";
import type { EmptyGhost } from "../empty-state/EmptyState";
import { extra, Panel, destinations } from "./Panels";
import { Examples } from "./Samples";
import { NoticeScope, ScenarioScope, useNotice } from "./shared";
import "./lab.css";
import "./examples.css";
const first: Partial<Record<EmptyGhost, number>> = { reminders: 0 };
export default function Tour({ ghost }: { ghost: EmptyGhost }) {
  const match = extra.findIndex((s) => s.ghost === ghost);
  const page = first[ghost] ?? (match < 0 ? 0 : match + 3);
  return (
    <NoticeScope>
      <Walkthrough initial={page} />
    </NoticeScope>
  );
}
function Walkthrough({ initial }: { initial: number }) {
  const [history, visit] = useState([initial]),
    [revision, reset] = useState(0);
  const [visited, remember] = useState([initial]);
  const [targets, target] = useState<Record<number, { index: number }>>({});
  const current = history[history.length - 1];

  const notify = useNotice();
  const ref = useRef<HTMLDivElement>(null);
  function navigate(next: number[]) {
    notify();
    visit(next);
    requestAnimationFrame(() => ref.current?.focus({ preventScroll: false }));
  }
  function go(next: number, property?: number) {
    remember((pages) => (pages.includes(next) ? pages : [...pages, next]));
    if (property !== undefined)
      target((last) => ({ ...last, [next]: { index: property } }));
    const i = history.indexOf(next);
    navigate(i < 0 ? [...history, next] : history.slice(0, i + 1));
  }
  const actions = (
    <div className="fl-head">
      {history.length > 1 && (
        <button
          type="button"
          aria-label="Back"
          onClick={() => navigate(history.slice(0, -1))}
        >
          <CaretLeft />
        </button>
      )}
      <button
        type="button"
        aria-label="Reset example"
        onClick={() => {
          reset((n) => n + 1);
          remember([initial]);
          target({});
          navigate([initial]);
        }}
      >
        <ArrowCounterClockwise />
      </button>
    </div>
  );
  return (
    <div
      className="fl-lab fl-tour"
      data-appearance="futureglass"
      data-fg-neutral=""
      ref={ref}
      tabIndex={-1}
      aria-label="Interactive example"
      role="region"
    >
      <ScenarioScope key={revision}>
        {visited.map((page) => {
          const spec = extra[page - 3];
          return (
            <div
              key={page}
              hidden={page !== current}
              className="fl-stack fl-in"
              style={page === current ? undefined : { display: "none" }}
            >
              {page < 3 ? (
                <Examples actions={actions} />
              ) : (
                <div className="fl-panel ex-panel">
                  <div className="fl-between">
                    <strong>{spec.panel}</strong>
                    <div className="fl-row">
                      <span className="fl-tag">Example</span>
                      {actions}
                    </div>
                  </div>
                  <Panel page={page} go={go} target={targets[page]} />
                </div>
              )}
              {spec && (
                <div className="fl-related">
                  {spec.links.map((n) => {
                    const [Icon, title] = destinations[n];
                    return (
                      <button key={n} onClick={() => go(n)}>
                        <Icon />
                        {title}
                        <CaretRight />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </ScenarioScope>
    </div>
  );
}
