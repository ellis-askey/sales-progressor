"use client";

import { useLayoutEffect, useRef } from "react";

export function useHubRowFocus<T extends HTMLElement = HTMLElement>() {
  const region = useRef<T>(null);
  const lastFocusedRow = useRef<string | null>(null);
  const portalFocus = useRef<Element | null>(null);
  const pending = useRef<{ id: string; next: string[]; scope: HTMLElement | null } | null>(null);

  function rememberFocus(target: EventTarget) {
    if (!(target instanceof Element)) return;
    const inside = region.current?.contains(target);
    portalFocus.current = inside ? null : target;
    if (inside) lastFocusedRow.current = target.closest<HTMLElement>("[data-hub-row]")?.dataset.hubRow ?? null;
  }

  function beforeRemove(id: string) {
    const rows = Array.from(region.current?.querySelectorAll<HTMLElement>("[data-hub-row]") ?? []);
    const index = rows.findIndex((row) => row.dataset.hubRow === id);
    const active = document.activeElement;
    if (index < 0 || (!rows[index].contains(active) && !((active === document.body || active === portalFocus.current) && lastFocusedRow.current === id))) return false;
    pending.current = {
      id,
      scope: rows[index].closest<HTMLElement>("[data-hub-focus-scope]"),
      next: [...rows.slice(index + 1), ...rows.slice(0, index).reverse()].map((row) => row.dataset.hubRow!),
    };
    return true;
  }

  useLayoutEffect(() => {
    const update = pending.current;
    if (!update || !region.current) return;
    const scope = update.scope ?? region.current;
    const rows = Array.from(scope.querySelectorAll<HTMLElement>("[data-hub-row]"))
      .filter((row) => row.isConnected && row.getClientRects().length && !row.closest("[inert]"));
    if (rows.some((row) => row.dataset.hubRow === update.id)) return;
    pending.current = null;
    const active = document.activeElement;
    if (active && active !== document.body && active !== region.current && active !== portalFocus.current) return;
    const nextRow = update.next.map((id) => rows.find((row) => row.dataset.hubRow === id)).find(Boolean) ?? rows[0];
    const target = nextRow?.querySelector<HTMLElement>(".hw-actions button:not(:disabled), .hop-row-tools button:not(:disabled)")
      ?? nextRow?.querySelector<HTMLElement>("a[href], button:not(:disabled)")
      ?? (scope.isConnected ? scope.querySelector<HTMLElement>("[data-hub-focus-fallback]") : null)
      ?? region.current.querySelector<HTMLElement>("[data-hub-focus-fallback]");
    target?.focus();
  });

  return { region, beforeRemove, rememberFocus };
}
