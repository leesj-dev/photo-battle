import { clsx } from "clsx";

export const APP_TIME_ZONE = "Asia/Seoul";

export function cn(...inputs: Array<string | false | null | undefined>) {
  return clsx(inputs);
}

function normalizeDate(value: string | Date | null | undefined) {
  if (!value) {
    return null;
  }

  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? null : date;
}

function getTimeZoneParts(
  value: string | Date | null | undefined,
  timeZone = APP_TIME_ZONE,
) {
  const date = normalizeDate(value);
  if (!date) {
    return null;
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

  return {
    year: getPart("year"),
    month: getPart("month"),
    day: getPart("day"),
    hour: getPart("hour"),
    minute: getPart("minute"),
  };
}

export function parseKstDateTimeInput(value: string | null | undefined) {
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

  return new Date(Date.UTC(year, month - 1, day, hours - 9, minutes, 0, 0));
}

export function formatKstDateTimeInput(
  value: string | Date | null | undefined,
) {
  const parts = getTimeZoneParts(value);
  if (!parts) {
    return "";
  }

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function formatMinuteDateTimeInAppTimeZone(
  value: string | Date | null | undefined,
) {
  const parts = getTimeZoneParts(value);
  if (!parts) {
    return "정보 없음";
  }

  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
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
  const parts = getTimeZoneParts(value, timeZone);
  if (!parts) {
    return "정보 없음";
  }
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

export function toSentenceCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
