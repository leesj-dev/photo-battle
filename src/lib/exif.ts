import { readFile } from "node:fs/promises";
import path from "node:path";

import { readImageDimensions } from "@/lib/image";

export interface ExtractedMetadata {
  exif: Record<string, unknown>;
  cameraLabel: string;
  focalLength: number | null;
  focalLength35: number | null;
}

const WASM_PATH = path.join(
  process.cwd(),
  "node_modules",
  "@6over3",
  "zeroperl-ts",
  "dist",
  "cjs",
  "zeroperl.wasm",
);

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

type ExifToolJsonRecord = Record<string, unknown>;

let wasmBufferPromise: Promise<Buffer> | null = null;
let parseMetadataPromise: Promise<
  typeof import("@uswriting/exiftool").parseMetadata
> | null = null;
let exifToolQueue = Promise.resolve();

function getWasmBuffer() {
  if (!wasmBufferPromise) {
    wasmBufferPromise = readFile(WASM_PATH);
  }

  return wasmBufferPromise;
}

async function getParseMetadata() {
  if (!parseMetadataPromise) {
    parseMetadataPromise = import("@uswriting/exiftool").then((module) => module.parseMetadata);
  }

  return parseMetadataPromise;
}

async function withExifToolLock<T>(run: () => Promise<T>) {
  const previous = exifToolQueue;
  let release!: () => void;

  exifToolQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous;

  try {
    return await run();
  } finally {
    release();
  }
}

function normalizeExifValue(value: unknown): unknown {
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
      .map((entry) => normalizeExifValue(entry))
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

async function readExifWithWasmExifTool(
  buffer: Buffer,
  originalFilename?: string,
): Promise<Record<string, unknown>> {
  const parseMetadata = await getParseMetadata();

  return withExifToolLock(async () => {
    const scopedGlobal = globalThis as typeof globalThis & {
      window?: object;
      document?: object;
    };
    const mutableGlobal = scopedGlobal as Record<string, unknown>;
    const previousWindow = Object.getOwnPropertyDescriptor(scopedGlobal, "window");
    const previousDocument = Object.getOwnPropertyDescriptor(scopedGlobal, "document");

    try {
      Object.defineProperty(scopedGlobal, "window", {
        configurable: true,
        enumerable: false,
        writable: true,
        value: {},
      });
      Object.defineProperty(scopedGlobal, "document", {
        configurable: true,
        enumerable: false,
        writable: true,
        value: {},
      });

      const result = await parseMetadata<ExifToolJsonRecord[]>(
        {
          name: originalFilename?.trim() || "photo.jpg",
          data: buffer,
        },
        {
          args: ["-json", "-n", ...EXIFTOOL_KEYS.map((key) => `-${key}`)],
          fetch: async () => new Response(new Uint8Array(await getWasmBuffer())),
          transform: (raw) => JSON.parse(raw) as ExifToolJsonRecord[],
        },
      );

      if (!result.success) {
        throw new Error(result.error || "Failed to parse EXIF metadata");
      }

      const first = Array.isArray(result.data) ? result.data[0] : undefined;
      if (!first || typeof first !== "object") {
        return {};
      }

      return Object.fromEntries(
        Object.entries(first).flatMap(([key, value]) => {
          const normalized = normalizeExifValue(value);
          return normalized === undefined ? [] : [[key, normalized] as const];
        }),
      );
    } finally {
      if (previousWindow) {
        Object.defineProperty(scopedGlobal, "window", previousWindow);
      } else {
        delete mutableGlobal.window;
      }

      if (previousDocument) {
        Object.defineProperty(scopedGlobal, "document", previousDocument);
      } else {
        delete mutableGlobal.document;
      }
    }
  });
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
    readExifWithWasmExifTool(buffer, originalFilename).catch(() => ({})),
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
