"use client";

import { cn } from "@/lib/utils/cn";

export function StatusBadge({
  ok,
  label,
  className,
}: {
  ok: boolean;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide border",
        ok
          ? "bg-emerald-500/10 border-emerald-400/30 text-emerald-300"
          : "bg-amber-500/10 border-amber-400/30 text-amber-300",
        className
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          ok ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-amber-400"
        )}
      />
      {label}
    </span>
  );
}
