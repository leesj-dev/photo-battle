import type { Metadata } from "sharp";

// 디코딩하면 픽셀당 3바이트와 그만큼의 WASM 메모리를 더 쓰므로 서버 메모리를 넘기지 않게 막는다.
const MAX_HEIC_PIXELS = 100_000_000;

/** npm으로 설치되는 sharp에는 HEVC 디코더가 없다. AV1을 담은 HEIF는 sharp가 직접 읽는다. */
export function needsHeicDecoder(metadata: Metadata) {
  return metadata.format === "heif" && metadata.compression === "hevc";
}

/**
 * HEIC의 대표 이미지를 sharp가 읽을 수 있는 무압축 TIFF로 바꾼다.
 * 회전은 libheif가 이미 적용하므로 결과에 방향 정보를 넣지 않는다.
 * 색 공간은 바꾸지 않으므로 ICC 프로파일을 함께 담는다.
 */
export async function decodeHeic(buffer: Buffer, metadata: Metadata) {
  if (metadata.width * metadata.height > MAX_HEIC_PIXELS) {
    throw new Error("HEIC 사진이 너무 큽니다. 1억 화소 이하만 처리할 수 있습니다.");
  }

  const { default: createLibheif } = await import("libheif-js/libheif-wasm/libheif-bundle.js");
  // WASM 메모리는 한 번 늘어나면 줄지 않으므로 사진마다 새로 만들고 통째로 버린다.
  const libheif = createLibheif();
  const context = libheif.heif_context_alloc();
  const read = libheif.heif_context_read_from_memory(context, buffer);
  if (read.code !== libheif.heif_error_code.heif_error_Ok) {
    throw new Error(`HEIC 파일을 읽지 못했습니다. ${read.message}`);
  }

  const handle = libheif.heif_js_context_get_primary_image_handle(context);
  if ("code" in handle) {
    throw new Error(`HEIC 대표 이미지를 찾지 못했습니다. ${handle.message}`);
  }

  const image = await libheif.heif_js_decode_image2(
    handle,
    libheif.heif_colorspace.heif_colorspace_RGB,
    libheif.heif_chroma.heif_chroma_interleaved_RGB,
  );
  if ("code" in image) {
    throw new Error(`HEIC 디코딩에 실패했습니다. ${image.message}`);
  }

  const { width, height, stride, data } = image.channels[0];
  const { tiff, pixels } = createRgbTiff(width, height, metadata.icc);
  const rowBytes = width * 3;
  for (let row = 0; row < height; row += 1) {
    pixels.set(data.subarray(row * stride, row * stride + rowBytes), row * rowBytes);
  }
  return tiff;
}

/** sharp의 raw 입력에는 ICC 프로파일을 붙일 수 없어서 TIFF 헤더를 직접 만든다. */
function createRgbTiff(width: number, height: number, icc: Buffer | undefined) {
  const profile = icc?.toString("latin1", 16, 20) === "RGB " ? icc : undefined;
  const entryCount = profile ? 10 : 9;
  const bitsOffset = 8 + 2 + entryCount * 12 + 4;
  const profileOffset = bitsOffset + 6;
  const pixelOffset = profileOffset + (profile?.length ?? 0);
  const pixelBytes = width * height * 3;
  const tiff = Buffer.allocUnsafe(pixelOffset + pixelBytes);
  tiff.fill(0, 0, pixelOffset);

  const SHORT = 3;
  const LONG = 4;
  const UNDEFINED = 7;
  const entries = [
    [256, LONG, 1, width],
    [257, LONG, 1, height],
    [258, SHORT, 3, bitsOffset],
    [259, SHORT, 1, 1], // 무압축
    [262, SHORT, 1, 2], // RGB
    [273, LONG, 1, pixelOffset],
    [277, SHORT, 1, 3], // 채널 수
    [278, LONG, 1, height],
    [279, LONG, 1, pixelBytes],
    ...(profile ? [[34675, UNDEFINED, profile.length, profileOffset]] : []),
  ];

  tiff.write("II", 0, "latin1");
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(entries.length, 8);
  entries.forEach(([tag, type, count, value], index) => {
    const offset = 10 + index * 12;
    tiff.writeUInt16LE(tag, offset);
    tiff.writeUInt16LE(type, offset + 2);
    tiff.writeUInt32LE(count, offset + 4);
    // 리틀 엔디언이므로 SHORT 값 하나도 같은 자리에 놓인다.
    tiff.writeUInt32LE(value, offset + 8);
  });
  for (let channel = 0; channel < 3; channel += 1) {
    tiff.writeUInt16LE(8, bitsOffset + channel * 2);
  }
  profile?.copy(tiff, profileOffset);

  return { tiff, pixels: tiff.subarray(pixelOffset) };
}
