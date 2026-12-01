"use client";

import { useState, type ReactNode } from "react";

/**
 * The «+ إضافة» box under a list. It starts open when the list is empty and then opens and closes by hand
 * only: the first item added doesn't close it on the form's «تمت الإضافة ✓».
 */
export function AddDetails({ startOpen, label, children }: { startOpen: boolean; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <details className="admin-item border-dashed" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="font-medium text-link">+ {label}</span>
      </summary>
      {children}
    </details>
  );
}
