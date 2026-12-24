import sharp, { type Metadata } from "sharp";

import { decodeHeic, needsHeicDecoder } from "@/lib/heic";
import { IMAGE_VARIANT_SIZES, type ImageVariantSize } from "@/lib/image-variants";

const AVIF_QUALITY = 62;
// 4부터는 용량이 거의 줄지 않는데 변환 시간이 3배 넘게 늘어난다.
const AVIF_EFFORT = 3;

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

const LARGEST_VARIANT_SIZE = Math.max(...IMAGE_VARIANT_SIZES);
let heicQueue: Promise<void> = Promise.resolve();

function shrinkOriginal(source: Buffer) {
  return sharp(source)
    .rotate()
    .resize({
      width: LARGEST_VARIANT_SIZE,
      height: LARGEST_VARIANT_SIZE,
      fit: "inside",
      withoutEnlargement: true,
    })
    .toColorspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
}

/** 디코딩한 HEIC는 수백 MB를 차지할 수 있어서, 여러 요청이 겹쳐도 한 장씩 줄인다. */
function shrinkHeic(buffer: Buffer, metadata: Metadata) {
  const result = heicQueue.then(async () => shrinkOriginal(await decodeHeic(buffer, metadata)));
  heicQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

/** 회전과 sRGB 변환을 적용하고, 위치를 비롯한 메타데이터는 옮기지 않는다. */
export async function createImageVariants(
  buffer: Buffer,
  mimeType: string,
): Promise<Array<{ size: ImageVariantSize; data: Buffer }>> {
  if (!isJpegMime(mimeType) && !isHeicMime(mimeType)) {
    throw new Error("Unsupported image type. JPEG and HEIC only.");
  }

  const metadata = await sharp(buffer).metadata();
  // 큰 원본은 한 번만 디코딩하고, 나머지 크기는 줄인 결과에서 만든다.
  const { data, info } = needsHeicDecoder(metadata)
    ? await shrinkHeic(buffer, metadata)
    : await shrinkOriginal(buffer);
  const raw = { width: info.width, height: info.height, channels: info.channels };

  const variants: Array<{ size: ImageVariantSize; data: Buffer }> = [];
  for (const size of IMAGE_VARIANT_SIZES) {
    variants.push({
      size,
      data: await sharp(data, { raw })
        .resize({ width: size, height: size, fit: "inside", withoutEnlargement: true })
        .avif({ quality: AVIF_QUALITY, effort: AVIF_EFFORT })
        .toBuffer(),
    });
  }
  return variants;
}

export async function readImageDimensions(buffer: Buffer) {
  const metadata = await sharp(buffer, { failOn: "none" }).metadata();

  return {
    width: typeof metadata.width === "number" ? metadata.width : null,
    height: typeof metadata.height === "number" ? metadata.height : null,
    orientation: typeof metadata.orientation === "number" ? metadata.orientation : null,
  };
}
