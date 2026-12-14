"use client";
import type { LocNode } from "@/lib/client";

export function LocationSelect({ flat, value, onChange, allowNone = true, noneLabel = "Sem local", className = "" }: {
  flat: LocNode[]; value: number | null; onChange: (id: number | null) => void; allowNone?: boolean; noneLabel?: string; className?: string;
}) {
  return (
    <select className={`input ${className}`} value={value ?? ""} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      {allowNone && <option value="">{noneLabel}</option>}
      {flat.map((l) => (
        <option key={l.id} value={l.id}>
          {"  ".repeat(l.depth)}{l.icon ?? "📍"} {l.name}
        </option>
      ))}
    </select>
  );
}
