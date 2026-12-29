import { useEffect, useRef, useState, type ReactNode } from "react";
import { Package } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function ItemImage({
  src,
  alt,
  className,
  eager = false,
  compact = false,
  soldOut = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  eager?: boolean;
  /** Small thumbnail: tighter padding and a smaller placeholder icon. */
  compact?: boolean;
  /** Fades the photo and shows an "Out of stock" label over it. */
  soldOut?: boolean;
}) {
  const badge = soldOut ? (
    <span className="absolute left-2 top-2 rounded-full bg-destructive px-2.5 py-1 text-xs font-bold uppercase tracking-wider text-destructive-foreground shadow-soft">
      Out of stock
    </span>
  ) : null;
  if (!src) {
    return (
      <div className={cn("relative flex items-center justify-center bg-muted text-muted-foreground", className)}>
        <Package className={cn("opacity-50", compact ? "size-4" : "size-8")} aria-hidden="true" />
        {badge}
      </div>
    );
  }
  return <PhotoWithSkeleton src={src} alt={alt} className={className} eager={eager} compact={compact} soldOut={soldOut} badge={badge} />;
}

// Shows a grey pulsing placeholder until the photo has arrived.
function PhotoWithSkeleton({
  src,
  alt,
  className,
  eager,
  compact,
  soldOut,
  badge,
}: {
  src: string;
  alt: string;
  className: string | undefined;
  eager: boolean;
  compact: boolean;
  soldOut: boolean;
  badge: ReactNode;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setLoaded(false);
    // The photo may finish before the page is interactive, when onLoad never fires.
    const img = ref.current;
    if (img?.complete) setLoaded(true);
  }, [src]);
  return (
    <div className={cn("relative overflow-hidden bg-card", className)}>
      {loaded ? null : <Skeleton aria-hidden="true" className="absolute inset-0 rounded-none" />}
      <img
        ref={ref}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : "auto"}
        decoding="async"
        className={cn("relative h-full w-full object-contain", compact ? "p-0.5" : "p-2", soldOut && "opacity-40 grayscale")}
      />
      {badge}
    </div>
  );
}
