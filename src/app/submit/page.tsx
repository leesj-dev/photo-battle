import { SubmissionForm } from "@/components/submission-form";
import { PhasePill } from "@/components/phase-pill";
import { getLandingView } from "@/lib/data";

export default async function SubmitPage() {
  const view = await getLandingView();

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-5 py-14 sm:px-8 lg:py-18">
      <section className="space-y-5">
        <PhasePill>{view.phaseLabel}</PhasePill>
        <h1 className="section-title">사진 제출</h1>
        <p className="body-copy">
          제출이 완료되면 같은 브라우저에 edit token이 저장됩니다. 마감 전까지는 기존 묶음을 취소하고 새 사진 묶음을 다시 올리는 방식으로 교체합니다.
        </p>
        {view.outing ? (
          <p className="text-sm text-white/54">대상 출사: {view.outing.title}</p>
        ) : null}
      </section>
      <SubmissionForm
        backendReady={view.configured}
        currentPhase={view.currentPhase}
      />
    </div>
  );
}
