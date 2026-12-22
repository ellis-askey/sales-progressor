"use client";

import { GlassTabs } from "@/app/dev/futureglass/liquid-glass";
import { BlurCount } from "./BlurCount";
import { AnimatedNumber } from "./AnimatedNumber";
import "./summary-filters.css";

type SummaryOption<T extends string> = { value: T; label: string; count: number; tone?: "attention" };
const formatCount = (count: number) => Math.round(count).toLocaleString();

export function SummaryFilters<T extends string>({ label, options, value, onChange, blurOnChange = false }: {
  label: string;
  blurOnChange?: boolean;
  options: readonly SummaryOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  return (
    <GlassTabs
      aria-label={label}
      className="summary-filters"
      highlightClassName="summary-filters-selection"
      value={value}
      onValueChange={onChange}
      options={options.map(option => ({
        value: option.value,
        "aria-label": `${option.label}, ${formatCount(option.count)}`,
        label: (
          <span className="summary-filter-content" data-tone={option.count > 0 ? option.tone : undefined}>
            {blurOnChange ? <span className="summary-filter-count"><BlurCount value={option.count} /></span> : <AnimatedNumber className="summary-filter-count" value={option.count} format={formatCount} />}
            <span>{option.label}</span>
          </span>
        ),
      }))}
    />
  );
}
