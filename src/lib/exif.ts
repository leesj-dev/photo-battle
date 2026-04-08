import { randomUUID } from "node:crypto";
import { unlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { exiftool } from "exiftool-vendored";

import { readImageDimensions } from "@/lib/image";

export interface ExtractedMetadata {
  exif: Record<string, unknown>;
  cameraLabel: string;
  focalLength: number | null;
  focalLength35: number | null;
}

const EXIFTOOL_KEYS = [
  "Make",
  "Model",
  "LensModel",
  "LensType",
  "LensID",
  "LensSpec",
  "Lens",
  "LensInfo",
  "FocalLength",
  "FocalLengthIn35mmFormat",
  "FocalLength35efl",
  "ScaleFactor35efl",
  "ImageWidth",
  "ImageHeight",
  "ExifImageWidth",
  "ExifImageHeight",
  "Orientation",
  "DateTimeOriginal",
  "CreateDate",
  "DateTimeDigitized",
  "ModifyDate",
  "DateTime",
] as const;

function normalizeExifToolValue(value: unknown): unknown {
  if (value == null) {
    return undefined;
  }

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    const normalized = value
      .map((entry) => normalizeExifToolValue(entry))
      .filter((entry) => entry !== undefined);

    return normalized.length > 0 ? normalized : undefined;
  }

  if (
    typeof value === "object" &&
    "toISOString" in value &&
    typeof value.toISOString === "function"
  ) {
    try {
      return value.toISOString();
    } catch {
      return undefined;
    }
  }

  if (
    typeof value === "object" &&
    "toString" in value &&
    typeof value.toString === "function"
  ) {
    const stringified = value.toString();
    return stringified && stringified !== "[object Object]" ? stringified : undefined;
  }

  return undefined;
}

async function readExifWithExifTool(
  buffer: Buffer,
  originalFilename?: string,
): Promise<Record<string, unknown>> {
  const safeFilename = path.basename(originalFilename ?? "photo.jpg");
  const tempPath = path.join(
    os.tmpdir(),
    `${randomUUID()}-${safeFilename}`,
  );

  await writeFile(tempPath, buffer);

  try {
    const tags = await exiftool.read(tempPath);

    return Object.fromEntries(
      EXIFTOOL_KEYS.flatMap((key) => {
        const value = normalizeExifToolValue(tags[key]);
        return value === undefined ? [] : [[key, value] as const];
      }),
    );
  } finally {
    await unlink(tempPath).catch(() => {});
  }
}

function coerceExifNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }

    const numericPrefix = value.trim().match(/^-?\d+(?:\.\d+)?/);
    if (numericPrefix) {
      const prefixed = Number(numericPrefix[0]);
      return Number.isFinite(prefixed) ? prefixed : null;
    }
  }

  return null;
}

function coerceExifString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function coerceEquivalentFocalLength(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }

    const equivalentMatch = value.match(/35\s*mm equivalent:\s*(-?\d+(?:\.\d+)?)/i);
    if (equivalentMatch) {
      const equivalent = Number(equivalentMatch[1]);
      return Number.isFinite(equivalent) ? equivalent : null;
    }

    const numericPrefix = value.trim().match(/^-?\d+(?:\.\d+)?/);
    if (numericPrefix) {
      const prefixed = Number(numericPrefix[0]);
      return Number.isFinite(prefixed) ? prefixed : null;
    }
  }

  return null;
}

function roundExifNumber(value: number | null) {
  if (value === null) {
    return null;
  }

  const rounded = Number(value.toFixed(2));
  return Number.isFinite(rounded) ? rounded : null;
}

function extractLensLabel(exif: Record<string, unknown>) {
  return [
    exif.LensModel,
    exif.LensType,
    exif.LensID,
    exif.LensSpec,
    exif.Lens,
    exif.LensInfo,
  ]
    .map((value) => coerceExifString(value))
    .find(Boolean) ?? "";
}

function extractFocalLength35(
  exif: Record<string, unknown>,
  focalLength: number | null,
) {
  const directEquivalent =
    coerceEquivalentFocalLength(exif.FocalLengthIn35mmFormat) ??
    coerceEquivalentFocalLength(exif.FocalLength35efl);

  if (directEquivalent !== null) {
    return roundExifNumber(directEquivalent);
  }

  const scaleFactor = coerceExifNumber(exif.ScaleFactor35efl);
  if (focalLength !== null && scaleFactor !== null) {
    return roundExifNumber(focalLength * scaleFactor);
  }

  return null;
}

export async function extractPhotoMetadata(
  buffer: Buffer,
  originalFilename?: string,
): Promise<ExtractedMetadata> {
  const [exif, imageMetadata] = await Promise.all([
    readExifWithExifTool(buffer, originalFilename).catch(() => ({})),
    readImageDimensions(buffer).catch(() => ({
      width: null,
      height: null,
      orientation: null,
    })),
  ]);
  const normalizedExif: Record<string, unknown> = exif;

  if (
    coerceExifNumber(normalizedExif.PixelXDimension) === null &&
    coerceExifNumber(normalizedExif.ExifImageWidth) === null &&
    coerceExifNumber(normalizedExif.ImageWidth) === null &&
    imageMetadata.width
  ) {
    normalizedExif.ImageWidth = imageMetadata.width;
  }

  if (
    coerceExifNumber(normalizedExif.PixelYDimension) === null &&
    coerceExifNumber(normalizedExif.ExifImageHeight) === null &&
    coerceExifNumber(normalizedExif.ImageHeight) === null &&
    imageMetadata.height
  ) {
    normalizedExif.ImageHeight = imageMetadata.height;
  }

  if (
    coerceExifNumber(normalizedExif.Orientation) === null &&
    imageMetadata.orientation
  ) {
    normalizedExif.Orientation = imageMetadata.orientation;
  }

  const make = coerceExifString(normalizedExif.Make);
  const model = coerceExifString(normalizedExif.Model);
  const lens = extractLensLabel(normalizedExif);
  const focalLength = roundExifNumber(coerceExifNumber(normalizedExif.FocalLength));
  const focalLength35 = extractFocalLength35(normalizedExif, focalLength) ?? focalLength;

  return {
    exif: normalizedExif,
    cameraLabel: [make, model, lens].filter(Boolean).join(" / "),
    focalLength,
    focalLength35,
  };
}
