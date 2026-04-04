"use client";

import * as React from "react";
import { ko } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={ko}
      showOutsideDays={showOutsideDays}
      navLayout="around"
      className={cn("p-0 text-white", className)}
      classNames={{
        months: "flex flex-col gap-4",
        month: "grid w-full grid-cols-[2rem_1fr_2rem] items-center gap-y-4",
        month_caption:
          "col-start-2 row-start-1 flex h-9 items-center justify-center text-sm font-medium",
        caption_label: "text-sm font-medium text-white",
        nav: "absolute inset-x-0 top-0 z-10 flex items-center justify-between",
        button_previous: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "col-start-1 row-start-1 h-8 w-8 rounded-full text-white/70 hover:text-white",
        ),
        button_next: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "col-start-3 row-start-1 justify-self-end h-8 w-8 rounded-full text-white/70 hover:text-white",
        ),
        month_grid: "col-span-3 w-full border-collapse",
        weekdays: "grid grid-cols-7",
        weekday:
          "h-10 w-10 text-center text-[0.78rem] font-medium text-white/44",
        weeks: "grid gap-2",
        week: "grid grid-cols-7",
        day: "flex h-10 w-10 items-center justify-center p-0 text-sm",
        day_button: cn(
          buttonVariants({ variant: "ghost", size: "icon" }),
          "h-10 w-10 rounded-full p-0 font-normal text-white hover:bg-white/8",
        ),
        selected:
          "[&>button]:border-[#d97706] [&>button]:bg-[#d97706] [&>button]:text-white [&>button]:shadow-[0_0_0_1px_rgba(255,255,255,0.08)] [&>button]:hover:bg-[#f59e0b]",
        today: "[&>button]:border [&>button]:border-white/20 [&>button]:bg-white/6",
        outside: "text-white/20",
        disabled: "text-white/18 opacity-50",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ orientation, className: iconClassName, ...iconProps }) =>
          orientation === "left" ? (
            <ChevronLeft className={cn("h-4 w-4", iconClassName)} {...iconProps} />
          ) : (
            <ChevronRight className={cn("h-4 w-4", iconClassName)} {...iconProps} />
          ),
      }}
      {...props}
    />
  );
}

export { Calendar };
