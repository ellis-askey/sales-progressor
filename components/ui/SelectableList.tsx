"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { useReducedMotion } from "motion/react";
import { measureSelectionRow, travelSelection } from "@/lib/selection-motion";
import "./selectable-list.css";

// Like Arc RadioGroup, one absolute surface follows the measured row offset
// and height. List changes and reflows place it immediately; choices glide.
export function SelectableList({ children, selectedKey, className, listRef, role }: {
  children: ReactNode;
  selectedKey?: string;
  className?: string;
  role?: "rowgroup";
  listRef?: Ref<HTMLDivElement>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLSpanElement>(null);
  const last = useRef<{ key?: string; order: string; reduced?: boolean }>({ order: "" });
  const position = useRef("");
  const animation = useRef<ReturnType<typeof travelSelection> | null>(null);
  const reduced = useReducedMotion();
  useImperativeHandle(listRef, () => root.current!, []);

  function place(glide: boolean) {
    const highlight = surface.current;
    const row = root.current?.querySelector<HTMLElement>('[data-selectable-row][aria-pressed="true"], [data-selectable-row][aria-selected="true"]');
    if (!highlight) return;
    const next = row?.offsetHeight ? `${row.offsetTop} ${row.offsetHeight}` : "";
    if (position.current === next) return;
    const wasVisible = !!position.current;
    position.current = next;
    animation.current?.stop();
    if (!row || !next) {
      highlight.style.opacity = "0";
      return;
    }
    const target = measureSelectionRow(row);
    if (glide && wasVisible) {
      animation.current = travelSelection(highlight, target);
    } else {
      Object.assign(highlight.style, { transform: `translateY(${target.y}px)`, height: `${target.height}px`, opacity: "1" });
    }
  }

  useLayoutEffect(() => {
    const order = JSON.stringify(Array.from(root.current?.querySelectorAll<HTMLElement>("[data-selectable-row]") ?? [], row => row.dataset.selectableRow));
    const previous = last.current;
    if (reduced && !previous.reduced) position.current = "";
    place(Boolean(previous.key && previous.key !== selectedKey && previous.order === order && !reduced));
    last.current = { key: selectedKey, order, reduced: !!reduced };
    root.current?.setAttribute("data-ready", "");
  });

  useEffect(() => {
    const list = root.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => place(false));
    const observeRows = () => {
      observer.disconnect();
      observer.observe(list);
      list.querySelectorAll("[data-selectable-row]").forEach(row => observer.observe(row));
    };
    observeRows();
    const changes = new MutationObserver(observeRows);
    changes.observe(list, { childList: true });
    return () => { changes.disconnect(); observer.disconnect(); animation.current?.stop(); };
  }, []);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key) || event.altKey || event.ctrlKey || event.metaKey) return;
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(
      "button[data-selectable-row]:not(:disabled), [data-selectable-row] button[data-selectable-trigger]:not(:disabled)",
    ));
    const index = rows.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    const next = event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : index + (event.key === "ArrowDown" ? 1 : -1);
    event.preventDefault();
    if (rows[next]) { rows[next].focus(); rows[next].click(); }
  }

  return (
    <div ref={root} role={role} className={["selectable-list", className].filter(Boolean).join(" ")} onKeyDown={handleKey}>
      <span ref={surface} className="selectable-list-surface" aria-hidden="true" />
      {children}
    </div>
  );
}
