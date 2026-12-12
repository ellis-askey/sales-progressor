"use client";

import { useState } from "react";
import { SearchField } from "@/components/ui/SearchField";

export function RemindersSearchSpecimen() {
  const [query, setQuery] = useState("");

  return (
    <div className="rem-search">
      <SearchField futureGlass value={query} onChange={setQuery} placeholder="Search reminders" ariaLabel="Search reminders" />
    </div>
  );
}
