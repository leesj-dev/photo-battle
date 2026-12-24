// 축소본이 없는 기존 사진의 AVIF를 만든다. 이미 있는 사진은 건너뛰므로 다시 실행해도 된다.
import { asc } from "drizzle-orm";

import { getDb } from "@/lib/db/client";
import { photos } from "@/lib/db/schema";
import { ensurePhotoVariants } from "@/lib/photo-variants";

async function main() {
  const rows = await getDb()
    .select({
      id: photos.id,
      publicToken: photos.publicToken,
      originalPath: photos.originalPath,
      mimeType: photos.mimeType,
    })
    .from(photos)
    .orderBy(asc(photos.createdAt));

  let created = 0;
  let failed = 0;
  for (const [index, row] of rows.entries()) {
    try {
      const made = await ensurePhotoVariants(row);
      if (made) created += 1;
      console.log(`${index + 1}/${rows.length} ${row.id} ${made ? "생성" : "이미 있음"}`);
    } catch (error) {
      failed += 1;
      console.error(`${index + 1}/${rows.length} ${row.id} 실패:`, error instanceof Error ? error.message : error);
    }
  }

  console.log(`전체 ${rows.length}장, 생성 ${created}장, 실패 ${failed}장`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
