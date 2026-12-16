import { cn } from "@/lib/utils";

export function ProgressBar({
  loading,
  className,
}: {
  loading: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn("h-0.5 w-full overflow-hidden bg-transparent", className)}
      role="progressbar"
      aria-busy={loading}
    >
      {loading ? (
        <div className="h-full w-1/3 animate-pulse bg-primary transition-all" />
      ) : null}
    </div>
  );
}
