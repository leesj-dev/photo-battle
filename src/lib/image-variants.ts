// 축소본의 긴 변 길이(px). 브라우저와 서버가 함께 쓴다.
export const IMAGE_VARIANT_SIZES = [640, 1280, 2560] as const;
export type ImageVariantSize = (typeof IMAGE_VARIANT_SIZES)[number];
export const DEFAULT_IMAGE_VARIANT_SIZE: ImageVariantSize = 1280;

export function parseImageVariantSize(value: string | null): ImageVariantSize {
  return (
    IMAGE_VARIANT_SIZES.find((size) => String(size) === value) ??
    DEFAULT_IMAGE_VARIANT_SIZE
  );
}

function isResizable(src: string) {
  return src.startsWith("/api/");
}

/** 자리표시자(data URL)처럼 크기를 고를 수 없는 주소는 그대로 돌려준다. */
export function imageVariantSrc(src: string, size: ImageVariantSize) {
  return isResizable(src) ? `${src}?size=${size}` : src;
}

/** `w` 값이 긴 변 기준이므로 `sizes`에도 화면에 보이는 긴 변의 길이를 적어야 한다. */
export function imageVariantSrcSet(src: string) {
  return isResizable(src)
    ? IMAGE_VARIANT_SIZES.map((size) => `${imageVariantSrc(src, size)} ${size}w`).join(", ")
    : undefined;
}
