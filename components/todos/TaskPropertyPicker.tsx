'use client';

import { useState } from "react";
import { SearchField } from "@/components/ui/SearchField";

export function TaskPropertyPicker({ files, value, onChange }: {
  files: { id: string; propertyAddress: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const selected = files.find(file => file.id === value);
  const term = query.trim().toLowerCase();
  const matches = term ? files.filter(file => file.propertyAddress.toLowerCase().includes(term)).slice(0, 8) : [];
  return <div className="fgtd-property-picker">
    <SearchField futureGlass ariaLabel="Find a property" placeholder="Find a property" value={query} onChange={setQuery} />
    {selected && <button type="button" className="hw-quiet" onClick={() => onChange("")}>Remove {selected.propertyAddress}</button>}
    {term && (matches.length ? <ul className="fgtd-picker" aria-label="Matching properties">
      {matches.map(file => <li key={file.id}><button type="button" className="hw-quiet" onClick={() => {
        onChange(file.id);
        setQuery("");
      }}>{file.propertyAddress}</button></li>)}
    </ul> : <p role="status">No matching properties</p>)}
  </div>;
}
