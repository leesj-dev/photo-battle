"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function parseLocalDateTime(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const [datePart, timePart = "00:00"] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hours, minutes] = timePart.split(":").map(Number);

  if (
    !year ||
    !month ||
    !day ||
    Number.isNaN(hours) ||
    Number.isNaN(minutes)
  ) {
    return null;
  }

  return new Date(year, month - 1, day, hours, minutes, 0, 0);
}

function toLocalValue(date: Date) {
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join("-") + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDisplay(date: Date) {
  const hours = date.getHours();
  const period = hours < 12 ? "오전" : "오후";
  const displayHours = hours % 12 || 12;

  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 ${period} ${pad(displayHours)}:${pad(date.getMinutes())}`;
}

interface DateTimePickerProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

function DateTimePicker({
  value,
  onChange,
  disabled,
  placeholder = "날짜와 시간을 선택하세요",
  className,
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [draftValue, setDraftValue] = useState(value);

  const selected = parseLocalDateTime(draftValue);
  const committed = parseLocalDateTime(value);
  const timeValue = selected
    ? `${pad(selected.getHours())}:${pad(selected.getMinutes())}`
    : "00:00";

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          setDraftValue(value);
        }
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          className={cn(
            "h-12 w-full justify-between rounded-[1.2rem] px-4 font-medium",
            !selected && "text-white/42",
            className,
          )}
        >
          <span className="truncate">
            {committed ? formatDisplay(committed) : placeholder}
          </span>
          <CalendarDays className="h-4 w-4 text-white/60" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-4">
        <div className="grid gap-4">
          <Calendar
            mode="single"
            selected={selected ?? undefined}
            onSelect={(nextDate) => {
              if (!nextDate) {
                return;
              }

              const base = selected ?? new Date();
              const merged = new Date(
                nextDate.getFullYear(),
                nextDate.getMonth(),
                nextDate.getDate(),
                base.getHours(),
                base.getMinutes(),
                0,
                0,
              );
              setDraftValue(toLocalValue(merged));
            }}
          />
          <div className="grid gap-2">
            <span className="text-xs tracking-widest text-white/48">
              시각
            </span>
            <Input
              type="time"
              step="60"
              value={timeValue}
              onChange={(event) => {
                const [hours, minutes] = event.target.value.split(":").map(Number);
                const base = selected ?? new Date();
                const merged = new Date(
                  base.getFullYear(),
                  base.getMonth(),
                  base.getDate(),
                  Number.isNaN(hours) ? 0 : hours,
                  Number.isNaN(minutes) ? 0 : minutes,
                  0,
                  0,
                );
                setDraftValue(toLocalValue(merged));
              }}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraftValue(value);
                setOpen(false);
              }}
            >
              취소
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onChange(draftValue);
                setOpen(false);
              }}
            >
              적용
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export { DateTimePicker };
