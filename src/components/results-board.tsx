/* eslint-disable @next/next/no-img-element */

import type { ResultsView } from "@/lib/types";

export function ResultsBoard({ view }: { view: ResultsView }) {
  if (!view.published) {
    return (
      <section className="rounded-[34px] border border-white/10 bg-white/[0.03] p-8 text-white/72">
        <p className="eyebrow">Results</p>
        <h2 className="mt-4 text-3xl font-semibold text-white">아직 발표 전입니다</h2>
        <p className="mt-4 max-w-2xl text-base leading-7">
          관리자에서 집계를 확정하고 publish 해야 공개 결과 페이지에 수상자가 표시됩니다.
        </p>
      </section>
    );
  }

  return (
    <section className="grid gap-6 lg:grid-cols-2">
      {view.awards.map((award) => (
        <article
          key={award.slot}
          className="overflow-hidden rounded-[34px] border border-white/10 bg-white/[0.03]"
        >
          {award.photo ? (
            <img src={award.photo.imageSrc} alt={award.photo.title} className="aspect-[16/10] w-full object-cover" />
          ) : (
            <div className="aspect-[16/10] bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_40%),linear-gradient(135deg,#080808,#1a1a1a)]" />
          )}
          <div className="space-y-3 px-6 py-6">
            <p className="eyebrow">{award.title}</p>
            <h3 className="text-3xl font-semibold text-white">{award.winnerName}</h3>
            <p className="text-sm text-white/56">{award.winnerStudentId}</p>
            <p className="text-base text-white/74">{award.scoreLabel}</p>
          </div>
        </article>
      ))}
    </section>
  );
}
