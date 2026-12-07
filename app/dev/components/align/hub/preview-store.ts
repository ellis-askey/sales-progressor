"use client";

// preview-store.ts — a tiny client store for the account-exclusive Hub DEV preview
// toggles (diary / forecast → real vs representative fixture data). Module-level +
// useSyncExternalStore so the floating dev control and the workspaces share it with
// no provider. Dev-only + gated at render (the control + fixtures only mount for the
// authorised account); this never touches real data — it swaps presentation inputs
// client-side, so genuine transactions/dates/operations are untouched.

import { useSyncExternalStore } from "react";

export type PreviewState = { diary: boolean; forecast: boolean };
let state: PreviewState = { diary: false, forecast: false };
const subs = new Set<() => void>();

export function getPreview(): PreviewState { return state; }
export function setPreview(patch: Partial<PreviewState>): void {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
function subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; }

export function usePreview(): PreviewState {
  return useSyncExternalStore(subscribe, getPreview, getPreview);
}
