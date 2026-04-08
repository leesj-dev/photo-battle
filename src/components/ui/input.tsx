import * as React from "react";

import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "flex h-12 w-full rounded-[1.2rem] border border-white/10 bg-white/4 px-4 py-3 text-base text-white outline-none transition-colors placeholder:text-white/30 disabled:cursor-not-allowed disabled:opacity-45 md:text-sm",
        "focus-visible:border-white/28 focus-visible:bg-white/6",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
