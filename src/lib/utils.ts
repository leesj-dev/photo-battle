import { clsx } from "clsx";

export const APP_TIME_ZONE = "UTC";

export function cn(...inputs: Array<string | false | null | undefined>) {
  return clsx(inputs);
}

function padDateTimePart(value: number) {
  return String(value).padStart(2, "0");
}

function normalizeDate(value: string | Date | null | undefined) {
  if (!value) {
    return null;
  }

  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseUtcDateTimeInput(value: string | null | undefined) {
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

  return new Date(Date.UTC(year, month - 1, day, hours, minutes, 0, 0));
}

export function formatUtcDateTimeInput(
  value: string | Date | null | undefined,
) {
  const date = normalizeDate(value);
  if (!date) {
    return "";
  }

  return [
    date.getUTCFullYear(),
    padDateTimePart(date.getUTCMonth() + 1),
    padDateTimePart(date.getUTCDate()),
  ].join("-") + `T${padDateTimePart(date.getUTCHours())}:${padDateTimePart(date.getUTCMinutes())}`;
}

export function formatUtcMinuteDateTime(
  value: string | Date | null | undefined,
) {
  const date = normalizeDate(value);
  if (!date) {
    return "정보 없음";
  }

  return `${date.getUTCFullYear()}-${padDateTimePart(date.getUTCMonth() + 1)}-${padDateTimePart(date.getUTCDate())} ${padDateTimePart(date.getUTCHours())}:${padDateTimePart(date.getUTCMinutes())} UTC`;
}

export function formatDateTime(value: string | Date | null | undefined) {
  const date = normalizeDate(value);
  if (!date) {
    return "정보 없음";
  }

  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function formatCompactDate(value: string | Date | null | undefined) {
  const date = normalizeDate(value);
  if (!date) {
    return "정보 없음";
  }

  return new Intl.DateTimeFormat("ko-KR", {
    timeZone: APP_TIME_ZONE,
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatDateTimeForDisplay(
  value: string | Date | null | undefined,
  timeZone = APP_TIME_ZONE,
) {
  const date = normalizeDate(value);
  if (!date) {
    return "정보 없음";
  }

  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${getPart("year")}-${getPart("month")}-${getPart("day")} ${getPart("hour")}:${getPart("minute")} UTC`;
}

export function toSentenceCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
