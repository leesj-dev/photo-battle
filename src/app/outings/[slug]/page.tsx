import { notFound, redirect } from "next/navigation";

import { OutingNav } from "@/components/outing-nav";
import { PhotoGallery } from "@/components/photo-gallery";
import { ResultsBoard } from "@/components/results-board";
import { getOutingLinks, getPastOutingView } from "@/lib/data";

export const dynamic = "force-dynamic";

function decodeSlug(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

export default async function PastOutingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const slug = decodeSlug((await params).slug);
  if (!slug) notFound();

  const [links, view] = await Promise.all([getOutingLinks(), getPastOutingView(slug)]);
  if (!view) notFound();
  if (view.kind === "active") redirect("/");

  return (
    <>
      <OutingNav links={links} currentSlug={slug} />
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-10 sm:px-8 sm:py-14">
        <h1 className="section-title">{view.title}</h1>
        {view.kind === "gallery" ? (
          <PhotoGallery
            photos={view.photos}
            title="갤러리"
            emptyMessage="표시할 사진이 없습니다."
          />
        ) : (
          <ResultsBoard view={view.results} />
        )}
      </div>
    </>
  );
}
