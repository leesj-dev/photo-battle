import { PhasePill } from "@/components/phase-pill";
import { VoteExperience } from "@/components/vote-experience";
import { getVoteView } from "@/lib/data";

export default async function VotePage() {
  const view = await getVoteView();

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-10 px-5 py-14 sm:px-8 lg:py-18">
      <section className="space-y-5">
        <PhasePill>{view.phaseLabel}</PhasePill>
        <h1 className="section-title">투표와 풀프레임 화각 퀴즈</h1>
        <p className="body-copy">
          모든 공개 이미지는 메타데이터와 원본 파일명을 제거한 익명화 버전으로만 제공됩니다. 초점거리(mm)와 휴대폰 카메라 24mm 기준 배율(x) 중 편한 방식으로 입력하세요.
        </p>
        {view.outing ? (
          <p className="text-sm text-white/54">대상 출사: {view.outing.title}</p>
        ) : null}
      </section>
      <VoteExperience view={view} />
    </div>
  );
}
