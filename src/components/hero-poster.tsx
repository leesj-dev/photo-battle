/* eslint-disable @next/next/no-img-element */

import Link from "next/link";

import { PhasePill } from "@/components/phase-pill";
import type { LandingView } from "@/lib/types";

export function HeroPoster({ view }: { view: LandingView }) {
  const leadPhoto = view.previewPhotos[0];

  return (
    <section className="relative isolate overflow-hidden border-b border-white/8">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(236,179,121,0.18),transparent_32%),radial-gradient(circle_at_20%_20%,rgba(129,187,255,0.14),transparent_25%),linear-gradient(135deg,#050505_0%,#101010_48%,#050505_100%)]" />
      <div className="absolute inset-y-0 right-0 hidden w-[52vw] overflow-hidden lg:block">
        <img
          src={leadPhoto.imageSrc}
          alt={leadPhoto.title}
          className="h-full w-full object-cover opacity-70 saturate-[0.88]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,#050505_0%,rgba(5,5,5,0.2)_40%,rgba(5,5,5,0.3)_100%)]" />
      </div>
      <div className="relative mx-auto grid min-h-[calc(100svh-73px)] w-full max-w-7xl items-end gap-16 px-5 py-14 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-center lg:py-20">
        <div className="max-w-2xl">
          <PhasePill>{view.phaseLabel}</PhasePill>
          <p className="mt-10 text-xs uppercase tracking-[0.42em] text-white/52">
            Club outing event / voting + focal quiz
          </p>
          <h1 className="mt-5 max-w-xl text-[clamp(3.6rem,10vw,8.8rem)] leading-[0.92] font-semibold tracking-[-0.05em] text-white">
            {view.title}
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/68 sm:text-lg">
            {view.subtitle}. 원본 제출, 관리자 검수, 메타데이터 제거 공개본, 그리고 화각 감각을 겨루는 3문항 퀴즈까지 한 흐름으로 연결됩니다.
          </p>
          {view.outing ? (
            <p className="mt-4 text-sm leading-7 text-white/54">
              현재 활성 출사: {view.outing.title}
              {view.outing.description ? ` / ${view.outing.description}` : ""}
            </p>
          ) : null}
          <div className="mt-8 flex flex-wrap gap-3 text-sm">
            <Link href="/submit" className="cta-primary">
              사진 제출하기
            </Link>
            <Link href="/vote" className="cta-secondary">
              투표와 퀴즈 보기
            </Link>
          </div>
          <div className="mt-10 grid gap-3 border-t border-white/10 pt-6 sm:grid-cols-3">
            {view.metrics.map((metric) => (
              <div key={metric.label}>
                <p className="text-xs uppercase tracking-[0.28em] text-white/42">
                  {metric.label}
                </p>
                <p className="mt-2 text-2xl font-semibold text-white">
                  {metric.value}
                </p>
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-5 lg:hidden">
          {view.previewPhotos.map((photo) => (
            <article key={photo.id} className="overflow-hidden rounded-[28px] border border-white/10">
              <img src={photo.imageSrc} alt={photo.title} className="aspect-[16/10] w-full object-cover" />
              <div className="flex items-center justify-between gap-4 bg-white/4 px-5 py-4">
                <div>
                  <p className="text-sm font-medium text-white">{photo.title}</p>
                  <p className="text-sm text-white/56">{photo.statement}</p>
                </div>
                <span className="text-xs uppercase tracking-[0.24em] text-white/44">
                  {photo.focalLabel}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
