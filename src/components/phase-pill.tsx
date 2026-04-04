import { cn } from "@/lib/utils";

export function PhasePill({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-white/14 bg-white/8 px-4 py-1.5 text-xs font-medium tracking-[0.24em] text-white/78 uppercase",
        className,
      )}
    >
      {children}
    </span>
  );
}
