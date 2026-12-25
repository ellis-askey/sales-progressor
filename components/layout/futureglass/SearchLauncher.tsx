"use client";

import { useEffect, useState } from "react";
import { MagnifyingGlass } from "@phosphor-icons/react";

export function SearchLauncher({ onOpen }: { onOpen: () => void }) {
  const [shortcut, setShortcut] = useState("");
  useEffect(() => {
    const touch = matchMedia("(hover: none) and (pointer: coarse)");
    const sync = () => setShortcut(touch.matches ? "" : /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K");
    sync();
    touch.addEventListener("change", sync);
    return () => touch.removeEventListener("change", sync);
  }, []);

  return <button type="button" className="agent-search-trigger fgsh-launcher"
    aria-label="Search" aria-keyshortcuts="Control+k Meta+k" onClick={onOpen}>
    <MagnifyingGlass size={16} aria-hidden />
    Search…
    {shortcut && <kbd aria-hidden>{shortcut}</kbd>}
  </button>;
}
