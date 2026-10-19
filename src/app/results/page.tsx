import { redirect } from "next/navigation";
import { PhaseAccessNote } from "@/components/phase-access-note";
import { ResultsBoard } from "@/components/results-board";
import { getLandingView, getResultsView } from "@/lib/data";
import { getPhaseAccessInfo } from "@/lib/phase-access";

export const dynamic = "force-dynamic";

export default async function ResultsPage() {
  const landing = await getLandingView();
  if (landing.outing?.mode === "gallery") redirect("/");
  const view = await getResultsView();
  const access = getPhaseAccessInfo(view.outing, "results");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-14 sm:px-8 lg:py-18">
      <section className="space-y-5">
        <h1 className="section-title">당첨자 발표</h1>
      </section>
      <PhaseAccessNote info={access} />
      <ResultsBoard view={view} />
    </div>
  );
}
