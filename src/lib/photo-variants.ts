import "server-only";

import { getOptionalServerEnv } from "@/lib/env.server";
import { createImageVariants } from "@/lib/image";
import { IMAGE_VARIANT_SIZES, type ImageVariantSize } from "@/lib/image-variants";
import { deleteObjects, downloadObject, isObjectNotFound, objectExists, uploadObject } from "@/lib/r2";

// 검수 전 사진도 있으므로 비공개인 업로드 버킷에 두고, 열람 권한은 API에서 확인한다.
export function photoVariantKey(publicToken: string, size: ImageVariantSize) {
  return `previews/${publicToken}-${size}.avif`;
}

export function photoVariantKeys(publicToken: string) {
  return IMAGE_VARIANT_SIZES.map((size) => photoVariantKey(publicToken, size));
}

export async function savePhotoVariants(publicToken: string, original: Buffer, mimeType: string) {
  const { uploadBucket: bucket } = getOptionalServerEnv();
  const variants = await createImageVariants(original, mimeType);
  await Promise.all(
    variants.map(({ size, data }) =>
      uploadObject({
        bucket,
        key: photoVariantKey(publicToken, size),
        body: data,
        contentType: "image/avif",
      }),
    ),
  );
}

/** 빠진 축소본이 있을 때만 원본을 내려받아 만든다. 새로 만들었으면 true를 돌려준다. */
export async function ensurePhotoVariants(photo: {
  publicToken: string;
  originalPath: string;
  mimeType: string;
}) {
  const { uploadBucket: bucket } = getOptionalServerEnv();
  const existing = await Promise.all(
    photoVariantKeys(photo.publicToken).map((key) => objectExists(bucket, key)),
  );
  if (existing.every(Boolean)) {
    return false;
  }

  const { buffer } = await downloadObject(bucket, photo.originalPath);
  await savePhotoVariants(photo.publicToken, buffer, photo.mimeType);
  return true;
}

/** 축소본을 만들기 전의 사진이면 null을 돌려준다. */
export async function loadPhotoVariant(publicToken: string, size: ImageVariantSize) {
  const { uploadBucket } = getOptionalServerEnv();
  try {
    return await downloadObject(uploadBucket, photoVariantKey(publicToken, size));
  } catch (error) {
    if (isObjectNotFound(error)) {
      return null;
    }
    throw error;
  }
}

export async function deletePhotoVariants(publicTokens: string[]) {
  const { uploadBucket } = getOptionalServerEnv();
  await deleteObjects(uploadBucket, publicTokens.flatMap(photoVariantKeys));
}
