import sharp from "sharp";

const PUBLIC_IMAGE_MAX_DIMENSION = 3840;
const PUBLIC_IMAGE_JPEG_QUALITY = 88;

export function isJpegMime(mimeType: string) {
  return mimeType === "image/jpeg" || mimeType === "image/jpg";
}

export function isHeicMime(mimeType: string) {
  return [
    "image/heic",
    "image/heif",
    "image/heic-sequence",
    "image/heif-sequence",
  ].includes(mimeType);
}

export function extensionFromMime(mimeType: string) {
  if (isJpegMime(mimeType)) {
    return "jpg";
  }

  if (isHeicMime(mimeType)) {
    return "heic";
  }

  return "bin";
}

export async function createPublicImageBuffer(
  buffer: Buffer,
  mimeType: string,
): Promise<{ data: Buffer; contentType: string }> {
  if (isJpegMime(mimeType) || isHeicMime(mimeType)) {
    const converted = await sharp(buffer)
      .rotate()
      .resize({
        width: PUBLIC_IMAGE_MAX_DIMENSION,
        height: PUBLIC_IMAGE_MAX_DIMENSION,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({
        quality: PUBLIC_IMAGE_JPEG_QUALITY,
        chromaSubsampling: "4:4:4",
        mozjpeg: true,
      })
      .toBuffer();

    return {
      data: converted,
      contentType: "image/jpeg",
    };
  }

  throw new Error("Unsupported image type. JPEG and HEIC only.");
}

export async function readImageDimensions(buffer: Buffer) {
  const metadata = await sharp(buffer, { failOn: "none" }).metadata();

  return {
    width: typeof metadata.width === "number" ? metadata.width : null,
    height: typeof metadata.height === "number" ? metadata.height : null,
    orientation: typeof metadata.orientation === "number" ? metadata.orientation : null,
  };
}
