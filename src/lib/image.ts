import sharp from "sharp";

const JPEG_SOI = 0xffd8;
const JPEG_SOS = 0xffda;
const JPEG_EOI = 0xffd9;

function hasSegmentPayload(marker: number) {
  if (marker === JPEG_SOS || marker === JPEG_EOI) {
    return false;
  }

  if (marker >= 0xffd0 && marker <= 0xffd7) {
    return false;
  }

  return marker !== 0xff01;
}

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

export function stripJpegMetadata(buffer: Buffer) {
  if (buffer.readUInt16BE(0) !== JPEG_SOI) {
    throw new Error("Invalid JPEG file.");
  }

  const chunks: Buffer[] = [buffer.subarray(0, 2)];
  let offset = 2;

  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      break;
    }

    let marker = buffer[offset + 1];
    let cursor = offset + 1;

    while (marker === 0xff) {
      cursor += 1;
      marker = buffer[cursor];
    }

    const markerCode = 0xff00 | marker;
    const markerOffset = cursor - 1;

    if (markerCode === JPEG_SOS) {
      const segmentLength = buffer.readUInt16BE(cursor + 1);
      const dataStart = markerOffset;
      const scanStart = cursor + 1 + segmentLength;
      chunks.push(buffer.subarray(dataStart, scanStart));
      chunks.push(buffer.subarray(scanStart));
      return Buffer.concat(chunks);
    }

    if (!hasSegmentPayload(markerCode)) {
      chunks.push(buffer.subarray(markerOffset, cursor + 1));
      offset = cursor + 1;
      continue;
    }

    const segmentLength = buffer.readUInt16BE(cursor + 1);
    const segmentEnd = cursor + 1 + segmentLength;
    const isMetadata =
      (markerCode >= 0xffe1 && markerCode <= 0xffef) || markerCode === 0xfffe;

    if (!isMetadata) {
      chunks.push(buffer.subarray(markerOffset, segmentEnd));
    }

    offset = segmentEnd;
  }

  return Buffer.concat(chunks);
}

export async function createPublicImageBuffer(
  buffer: Buffer,
  mimeType: string,
): Promise<{ data: Buffer; contentType: string }> {
  if (isJpegMime(mimeType)) {
    const metadata = await sharp(buffer).metadata();
    if (metadata.orientation && metadata.orientation !== 1) {
      const converted = await sharp(buffer)
        .rotate()
        .jpeg({
          quality: 100,
          chromaSubsampling: "4:4:4",
        })
        .toBuffer();

      return {
        data: converted,
        contentType: "image/jpeg",
      };
    }

    return {
      data: stripJpegMetadata(buffer),
      contentType: "image/jpeg",
    };
  }

  if (isHeicMime(mimeType)) {
    const converted = await sharp(buffer)
      .rotate()
      .jpeg({
        quality: 100,
        chromaSubsampling: "4:4:4",
      })
      .toBuffer();

    return {
      data: converted,
      contentType: "image/jpeg",
    };
  }

  throw new Error("Unsupported image type. JPEG and HEIC only.");
}
