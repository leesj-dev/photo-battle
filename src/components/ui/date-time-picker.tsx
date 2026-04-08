"use client";

import { useState } from "react";
import { CalendarDays } from "lucide-react";

import {
  cn,
  formatKstDateTimeInput,
  parseKstDateTimeInput,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function formatDisplay(date: Date) {
  const hours = Number(formatKstDateTimeInput(date).split("T")[1]?.split(":")[0] ?? "0");
  const period = hours < 12 ? "오전" : "오후";
  const displayHours = hours % 12 || 12;
  const [datePart, timePart = "00:00"] = formatKstDateTimeInput(date).split("T");
  const [year, month, day] = datePart.split("-");
  const [, minute = "00"] = timePart.split(":");

  return `${year}년 ${Number(month)}월 ${Number(day)}일 ${period} ${pad(displayHours)}:${minute}`;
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

  const selected = parseKstDateTimeInput(draftValue);
  const committed = parseKstDateTimeInput(value);
  const timeValue = selected
    ? (formatKstDateTimeInput(selected).split("T")[1] ?? "00:00")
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
              const [baseHours, baseMinutes] = (
                formatKstDateTimeInput(base).split("T")[1] ?? "00:00"
              )
                .split(":")
                .map(Number);
              const merged = new Date(Date.UTC(
                nextDate.getFullYear(),
                nextDate.getMonth(),
                nextDate.getDate(),
                (Number.isNaN(baseHours) ? 0 : baseHours) - 9,
                Number.isNaN(baseMinutes) ? 0 : baseMinutes,
                0,
                0,
              ));
              setDraftValue(formatKstDateTimeInput(merged));
            }}
          />
          <div className="grid gap-2">
            <span className="text-xs tracking-widest text-white/48">시각</span>
            <Input
              type="time"
              step="60"
              value={timeValue}
              onChange={(event) => {
                const [hours, minutes] = event.target.value.split(":").map(Number);
                const base = selected ?? new Date();
                const [baseYear, baseMonth, baseDay] = formatKstDateTimeInput(base)
                  .split("T")[0]
                  .split("-")
                  .map(Number);
                const merged = new Date(Date.UTC(
                  Number.isNaN(baseYear) ? 1970 : baseYear,
                  (Number.isNaN(baseMonth) ? 1 : baseMonth) - 1,
                  Number.isNaN(baseDay) ? 1 : baseDay,
                  (Number.isNaN(hours) ? 0 : hours) - 9,
                  Number.isNaN(minutes) ? 0 : minutes,
                  0,
                  0,
                ));
                setDraftValue(formatKstDateTimeInput(merged));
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
