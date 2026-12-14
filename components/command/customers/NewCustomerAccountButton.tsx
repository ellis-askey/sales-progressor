"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CreateCustomerAccount } from "./CreateCustomerAccount";

// Agencies workspace header entry point for non-prospect-originated customer
// creation (Batch 8B). Opens the shared CreateCustomerAccount panel in a small
// CC-dark modal; the same component the prospect drawer uses.

export function NewCustomerAccountButton() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="text-xs px-3 py-1.5 rounded-md bg-blue-950 text-blue-300 border border-blue-900 hover:bg-blue-900 transition-colors whitespace-nowrap"
      >
        New customer account
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 sm:p-8" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/60" />
          <div
            className="relative w-full max-w-md bg-neutral-950 border border-neutral-800 rounded-lg shadow-xl mt-8 max-h-[85vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-label="New customer account"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800">
              <h2 className="text-sm font-semibold text-neutral-100">New customer account</h2>
              <button onClick={() => setOpen(false)} className="text-neutral-500 hover:text-neutral-200 text-sm">
                Close
              </button>
            </div>
            <div className="p-4">
              <CreateCustomerAccount onCreated={() => router.refresh()} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
