import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import sharp from "sharp";

import { extractPhotoMetadata } from "../src/lib/exif";
import { createImageVariants } from "../src/lib/image";
import { imageVariantSrc, imageVariantSrcSet, parseImageVariantSize } from "../src/lib/image-variants";

const original = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#6688aa" } });

test("원본을 회전하고 메타데이터 없이 세 크기의 AVIF로 줄인다", async () => {
  const source = await original(3000, 2000)
    .withMetadata({ orientation: 6 })
    .withExifMerge({ IFD0: { Copyright: "secret" } })
    .jpeg()
    .toBuffer();
  const variants = await createImageVariants(source, "image/jpeg");

  assert.deepEqual(variants.map(({ size }) => size), [640, 1280, 2560]);
  for (const { size, data } of variants) {
    const metadata = await sharp(data).metadata();
    assert.equal(metadata.format, "heif");
    assert.equal(metadata.compression, "av1");
    assert.equal(metadata.height, size);
    assert.ok(metadata.width! < metadata.height!);
    assert.equal(metadata.exif, undefined);
  }
});

// 3000x2000 화면을 왼쪽 위부터 빨강, 초록, 파랑, 흰색으로 나눈 Display P3 사진을
// 방향 6(시계 방향 90도)으로 저장하고 macOS의 sips로 HEIC로 바꾼 파일이다.
const readHeic = () => readFile(new URL("./fixtures/rotated-p3.heic", import.meta.url));

test("HEIC를 한 번만 회전하고 색을 sRGB로 바꿔 세 크기의 AVIF로 줄인다", async () => {
  const source = await readHeic();
  const before = Buffer.from(source);
  const variants = await createImageVariants(source, "image/heic");

  assert.ok(source.equals(before));
  assert.deepEqual(variants.map(({ size }) => size), [640, 1280, 2560]);
  for (const { size, data } of variants) {
    const metadata = await sharp(data).metadata();
    assert.equal(metadata.compression, "av1");
    assert.equal(metadata.height, size);
    // 2560px로 줄인 결과에서 다시 줄이므로 반올림 오차가 1px까지 생긴다.
    assert.ok(Math.abs(metadata.width! - (size * 2) / 3) <= 1);
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.orientation, undefined);

    const { data: pixels, info } = await sharp(data).raw().toBuffer({ resolveWithObject: true });
    const corners = [
      [0.25, 0.25, [40, 40, 200]],
      [0.75, 0.25, [200, 40, 40]],
      [0.25, 0.75, [230, 230, 230]],
      [0.75, 0.75, [40, 160, 40]],
    ] as const;
    for (const [x, y, expected] of corners) {
      const offset =
        (Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * info.channels;
      const actual = [...pixels.subarray(offset, offset + 3)];
      assert.ok(
        actual.every((value, channel) => Math.abs(value - expected[channel]) <= 6),
        `${size}px (${x}, ${y}): ${actual}`,
      );
    }
  }
});

test("HEIC 원본에서 EXIF 화각을 읽는다", async () => {
  const metadata = await extractPhotoMetadata(await readHeic(), "photo.heic");
  assert.equal(metadata.focalLength35, 24);
});

test("손상된 HEIC는 오류로 끝나고 다음 사진은 처리한다", async () => {
  const source = await readHeic();
  await assert.rejects(createImageVariants(source.subarray(0, source.length >> 1), "image/heic"));
  assert.equal((await createImageVariants(source, "image/heic")).length, 3);
});

test("작은 원본은 확대하지 않는다", async () => {
  const variants = await createImageVariants(await original(800, 600).jpeg().toBuffer(), "image/jpeg");
  const widths = await Promise.all(variants.map(async ({ data }) => (await sharp(data).metadata()).width));
  assert.deepEqual(widths, [640, 800, 800]);
});

test("허용한 크기만 받고 자리표시자 주소는 바꾸지 않는다", () => {
  assert.equal(parseImageVariantSize("640"), 640);
  assert.equal(parseImageVariantSize("9999"), 1280);
  assert.equal(parseImageVariantSize(null), 1280);
  assert.equal(imageVariantSrc("data:image/svg+xml,x", 640), "data:image/svg+xml,x");
  assert.equal(imageVariantSrcSet("data:image/svg+xml,x"), undefined);
});
