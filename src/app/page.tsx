import { PhaseAccessNote } from "@/components/phase-access-note";
import { ResultsBoard } from "@/components/results-board";
import { SubmissionForm } from "@/components/submission-form";
import { VoteExperience } from "@/components/vote-experience";
import { getLandingView, getResultsView, getVoteView } from "@/lib/data";
import { getPhaseAccessInfo } from "@/lib/phase-access";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const view = await getLandingView();

  if (view.currentPhase === "submission") {
    const access = getPhaseAccessInfo(view.outing, "submission");

    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-5 py-14 sm:px-8 lg:py-18">
        <section className="space-y-5">
          <h1 className="section-title">사진 제출</h1>
          <p className="body-copy">
            마감 전까지는 기존 제출을 취소하고 교체할 수 있습니다.
          </p>
        </section>
        <PhaseAccessNote info={access} />
        <SubmissionForm
          backendReady={view.configured}
          currentPhase={view.currentPhase}
          isOpen={access.state === "open"}
          accessDescription={access.description}
        />
      </div>
    );
  }

  if (view.currentPhase === "voting") {
    const voteView = await getVoteView();
    const access = getPhaseAccessInfo(voteView.outing, "voting");

    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-5 py-14 sm:px-8 lg:py-18">
        <h1 className="section-title">투표 & 퀴즈</h1>
        <PhaseAccessNote info={access} />
        <VoteExperience view={voteView} />
      </div>
    );
  }

  if (view.currentPhase === "results") {
    const resultsView = await getResultsView();
    const access = getPhaseAccessInfo(resultsView.outing, "results");

    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-5 py-14 sm:px-8 lg:py-18">
        <section className="space-y-5">
          <h1 className="section-title">당첨자 발표</h1>
        </section>
        <PhaseAccessNote info={access} />
        <ResultsBoard view={resultsView} />
      </div>
    );
  }

  return (
    <main className="mx-auto flex min-h-[calc(100svh-73px)] w-full max-w-7xl items-center px-5 py-16 sm:px-8">
      <section className="max-w-3xl space-y-5">
        <h1 className="section-title">지금은 사진 검수 기간입니다</h1>
        <p className="body-copy">
          제출된 사진을 확인하고 투표와 퀴즈에 사용할 목록을 정리하고 있습니다.
          검수가 끝나면 투표와 퀴즈가 시작됩니다.
        </p>
        <p className="text-sm text-white/58">{view.deadlineLabel}</p>
        {view.issues.length > 0 ? (
          <div className="border-t border-amber-200/18 pt-5 text-sm text-amber-200/78">
            {view.issues.map((issue) => (
              <p key={issue}>{issue}</p>
            ))}
          </div>
        ) : null}
      </section>
    </main>
  );
}
