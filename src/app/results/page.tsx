import { PhasePill } from "@/components/phase-pill";
import { ResultsBoard } from "@/components/results-board";
import { getResultsView } from "@/lib/data";

export default async function ResultsPage() {
  const view = await getResultsView();

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-5 py-14 sm:px-8 lg:py-18">
      <section className="space-y-5">
        <PhasePill>{view.phaseLabel}</PhasePill>
        <h1 className="section-title">수상자 발표</h1>
        <p className="body-copy">
          투표 수상과 퀴즈 수상은 중복 당첨 방지 규칙을 적용해 최종 수상자를 확정합니다. 공개 페이지에는 당첨자만 노출됩니다.
        </p>
        {view.outing ? (
          <p className="text-sm text-white/54">대상 출사: {view.outing.title}</p>
        ) : null}
      </section>
      <ResultsBoard view={view} />
    </div>
  );
}
