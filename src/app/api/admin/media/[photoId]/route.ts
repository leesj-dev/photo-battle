export const runtime = "nodejs";

import { hasAdminSession } from "@/lib/admin-session";
import { getAdminPreview } from "@/lib/data";
import { jsonError } from "@/lib/http";
import { parseImageVariantSize } from "@/lib/image-variants";

export async function GET(
  request: Request,
  context: { params: Promise<{ photoId: string }> },
) {
  if (!(await hasAdminSession())) {
    return jsonError("Unauthorized", 401);
  }

  const { photoId } = await context.params;
  const size = parseImageVariantSize(new URL(request.url).searchParams.get("size"));
  const preview = await getAdminPreview(photoId, size);

  if (!preview) {
    return new Response("Not found", { status: 404 });
  }

  // 축소본이 없는 사진은 원본으로 보낸다. 나중에 축소본이 생길 수 있으므로 저장하지 않는다.
  if ("originalUrl" in preview) {
    return new Response(null, {
      status: 302,
      headers: { Location: preview.originalUrl, "Cache-Control": "no-store" },
    });
  }

  return new Response(preview.buffer, {
    headers: {
      "Content-Type": preview.contentType ?? "image/avif",
      "Cache-Control": "private, max-age=300",
    },
  });
}
