"use client";

import { ChevronIcon } from "@/components/arc/icon-morph/icon-morph";
import "./sortable-heading.css";

export function SortableHeading({ label, direction, onSort }: {
  label: string;
  direction?: "asc" | "desc";
  onSort: () => void;
}) {
  const order = direction === "asc" ? "ascending" : "descending";
  return <button type="button" className="fg-sort-heading" data-sorted={!!direction}
    aria-label={direction ? label + ", sorted " + order : "Sort by " + label} onClick={onSort}>
    <span>{label}</span><ChevronIcon state={direction === "asc"} size={14} />
  </button>;
}
