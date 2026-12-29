import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-baseline gap-0.5 font-display text-xl font-semibold tracking-tight", className)}>
      Hello Heart
    </span>
  );
}
