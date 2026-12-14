"use client";
export function Stepper({ value, onChange, min = 1 }: { value: number; onChange: (n: number) => void; min?: number }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-rope bg-white/5">
      <button type="button" className="w-9 h-9 text-lg" onClick={() => onChange(Math.max(min, value - 1))}>−</button>
      <span className="w-7 text-center text-sm font-semibold tabular-nums">{value}</span>
      <button type="button" className="w-9 h-9 text-lg" onClick={() => onChange(value + 1)}>+</button>
    </div>
  );
}
