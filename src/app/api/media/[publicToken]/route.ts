export const runtime = "nodejs";

import { getPublicAssetByToken } from "@/lib/data";

export async function GET(
  _request: Request,
  context: { params: Promise<{ publicToken: string }> },
) {
  const { publicToken } = await context.params;
  const asset = await getPublicAssetByToken(publicToken);

  if (!asset) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(asset.buffer, {
    status: 200,
    headers: {
      "Content-Type": asset.contentType,
      "Content-Disposition": `inline; filename="${asset.filename}"`,
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
    },
  });
}
