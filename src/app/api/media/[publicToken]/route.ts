export const runtime = "nodejs";

import { getPublicAssetByToken } from "@/lib/data";
import { parseImageVariantSize } from "@/lib/image-variants";

export async function GET(
  request: Request,
  context: { params: Promise<{ publicToken: string }> },
) {
  const { publicToken } = await context.params;
  const asset = await getPublicAssetByToken(
    publicToken,
    parseImageVariantSize(new URL(request.url).searchParams.get("size")),
  );

  if (!asset) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(asset.buffer, {
    status: 200,
    headers: {
      "Content-Type": asset.contentType,
      "Content-Disposition": `inline; filename="${asset.filename}"`,
      "Cache-Control": asset.cacheControl,
    },
  });
}
