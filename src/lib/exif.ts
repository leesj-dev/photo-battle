import exifr from "exifr";

export interface ExtractedMetadata {
  exif: Record<string, unknown>;
  cameraLabel: string;
  focalLength: number | null;
  focalLength35: number | null;
}

export async function extractPhotoMetadata(
  buffer: Buffer,
): Promise<ExtractedMetadata> {
  const parsed = (await exifr.parse(buffer)) as Record<string, unknown> | null;

  const exif = parsed ?? {};
  const make = typeof exif.Make === "string" ? exif.Make : "";
  const model = typeof exif.Model === "string" ? exif.Model : "";
  const lens =
    typeof exif.LensModel === "string"
      ? exif.LensModel
      : typeof exif.LensInfo === "string"
        ? exif.LensInfo
        : "";
  const focalLength =
    typeof exif.FocalLength === "number" ? exif.FocalLength : null;
  const focalLength35 =
    typeof exif.FocalLengthIn35mmFormat === "number"
      ? exif.FocalLengthIn35mmFormat
      : focalLength;

  return {
    exif,
    cameraLabel: [make, model, lens].filter(Boolean).join(" / "),
    focalLength,
    focalLength35,
  };
}
