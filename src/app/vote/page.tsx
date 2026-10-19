import { redirect } from "next/navigation";
import { PhaseAccessNote } from "@/components/phase-access-note";
import { VoteExperience } from "@/components/vote-experience";
import { getLandingView, getVoteView } from "@/lib/data";
import { getPhaseAccessInfo } from "@/lib/phase-access";

export const dynamic = "force-dynamic";

export default async function VotePage() {
  const landing = await getLandingView();
  if (landing.outing?.mode === "gallery") redirect("/");
  const view = await getVoteView();
  const access = getPhaseAccessInfo(view.outing, "voting");

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-4 py-14 sm:px-8 lg:py-18">
      <h1 className="section-title">투표 & 퀴즈</h1>
      <PhaseAccessNote info={access} />
      <VoteExperience view={view} />
    </div>
  );
}
