import { redirect } from "next/navigation";
import { PhaseAccessNote } from "@/components/phase-access-note";
import { SubmissionForm } from "@/components/submission-form";
import { getLandingView } from "@/lib/data";
import { getPhaseAccessInfo } from "@/lib/phase-access";

export const dynamic = "force-dynamic";

export default async function SubmitPage() {
  const view = await getLandingView();
  if (view.outing?.mode === "gallery") redirect("/");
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
