import { OutingNav } from "@/components/outing-nav";
import { PhotoGallery } from "@/components/photo-gallery";
import { PhaseAccessNote } from "@/components/phase-access-note";
import { ResultsBoard } from "@/components/results-board";
import { SubmissionForm } from "@/components/submission-form";
import { VoteExperience } from "@/components/vote-experience";
import { getGalleryPhotos, getLandingView, getOutingLinks, getResultsView, getVoteView } from "@/lib/data";
import { getPhaseAccessInfo } from "@/lib/phase-access";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [links, content] = await Promise.all([getOutingLinks(), renderActiveOuting()]);

  return (
    <>
      <OutingNav links={links} currentSlug={links.active?.slug ?? null} />
      {content}
    </>
  );
}

async function renderActiveOuting() {
  const view = await getLandingView();

  if (view.outing?.mode === "gallery") {
    const access = getPhaseAccessInfo(view.outing, "submission");
    const photos = await getGalleryPhotos();
    // 마감 후에는 지난 출사와 같이 갤러리만 보여준다.
    const submissionEnded = access.state === "ended";
    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-10 sm:px-8 sm:py-14">
        <header className="space-y-4">
          <h1 className="section-title">{view.outing.title}</h1>
          {submissionEnded ? null : <p className="body-copy">함께 담은 순간을 나눠 주세요.</p>}
        </header>
        {submissionEnded ? null : (
          <section aria-labelledby="submission-title" className="space-y-5">
            <div className="space-y-2">
              <h2 id="submission-title" className="text-2xl font-semibold text-white">사진 제출</h2>
              <p className="text-sm text-white/60">학번과 이름을 입력하고 사진을 최대 5장 제출해 주세요. 제출한 사진과 이름이 갤러리에 공개됩니다.</p>
            </div>
            {access.state !== "open" ? <PhaseAccessNote info={access} /> : null}
            <SubmissionForm backendReady={view.configured} currentPhase={view.currentPhase}
              isOpen={access.state === "open"} accessDescription={access.description} galleryMode />
          </section>
        )}
        <PhotoGallery
          photos={photos}
          title="갤러리"
          emptyMessage={submissionEnded ? "제출된 사진이 없습니다." : "아직 제출된 사진이 없습니다. 첫 사진을 올려 주세요."}
        />
      </div>
    );
  }

  if (view.currentPhase === "submission") {
    const access = getPhaseAccessInfo(view.outing, "submission");

    return (
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-14 sm:px-8 lg:py-18">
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
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-14 sm:px-8 lg:py-18">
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
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-14 sm:px-8 lg:py-18">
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
