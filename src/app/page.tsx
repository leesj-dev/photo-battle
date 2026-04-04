import { FadeIn } from "@/components/fade-in";
import { HeroPoster } from "@/components/hero-poster";
import { getLandingView } from "@/lib/data";

export default async function HomePage() {
  const view = await getLandingView();

  return (
    <>
      <HeroPoster view={view} />

      <section className="grid-lines border-b border-white/8">
        <div className="mx-auto grid w-full max-w-7xl gap-16 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:py-24">
          <FadeIn>
            <div className="space-y-5">
              <p className="eyebrow">Format</p>
              <h2 className="section-title">한 번은 이미지로, 한 번은 감각으로</h2>
              <p className="body-copy">
                제출 phase에서는 원본과 메타데이터를 받고, review phase에서는 관리자 검수와 퀴즈 후보 선정을 끝냅니다. voting phase에서는 익명 공개본만 사용하고, results phase에서 최종 수상만 공개합니다.
              </p>
            </div>
          </FadeIn>
          <FadeIn delay={0.08}>
            <div className="grid gap-4">
              {view.notices.map((notice) => (
                <article
                  key={notice}
                  className="soft-panel flex items-start gap-4 px-5 py-5 text-sm leading-7 text-white/70"
                >
                  <span className="mt-1 h-2.5 w-2.5 rounded-full bg-[#e6b57b]" />
                  <p>{notice}</p>
                </article>
              ))}
            </div>
          </FadeIn>
        </div>
      </section>

      <section className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 lg:py-24">
        <FadeIn className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Phases</p>
            <h2 className="section-title">네 단계 흐름</h2>
          </div>
          <p className="max-w-xl text-sm leading-7 text-white/58">{view.deadlineLabel}</p>
        </FadeIn>
        <div className="mt-12 grid gap-4 lg:grid-cols-4">
          {[
            ["01", "Submit", "학번과 이름 입력 후 최대 5장 원본 제출"],
            ["02", "Review", "관리자가 부합 여부와 크롭 여부를 확인"],
            ["03", "Vote / Quiz", "익명 공개본 Carousel과 화각 퀴즈 진행"],
            ["04", "Results", "중복 당첨 규칙을 반영해 최종 수상 공개"],
          ].map(([order, title, copy], index) => (
            <FadeIn key={title} delay={index * 0.06}>
              <article className="soft-panel h-full px-5 py-6">
                <p className="text-xs uppercase tracking-[0.28em] text-white/34">{order}</p>
                <h3 className="mt-6 text-2xl font-semibold text-white">{title}</h3>
                <p className="mt-4 text-sm leading-7 text-white/58">{copy}</p>
              </article>
            </FadeIn>
          ))}
        </div>
      </section>

      <section className="border-t border-white/8 bg-white/[0.02]">
        <div className="mx-auto grid w-full max-w-7xl gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:py-24">
          <FadeIn>
            <div className="space-y-4">
              <p className="eyebrow">Operational Notes</p>
              <h2 className="section-title">현재 백엔드 상태</h2>
              <p className="body-copy">
                이 프로젝트는 Vercel + Supabase + Drizzle 구성을 전제로 구현되어 있습니다. 아직 환경 변수가 비어 있으면 아래처럼 mock 데이터가 보이도록 만들어 두었습니다.
              </p>
            </div>
          </FadeIn>
          <FadeIn delay={0.08}>
            <div className="soft-panel grid gap-4 px-6 py-6">
              {view.issues.length === 0 ? (
                <p className="text-sm text-white/70">백엔드 연결이 준비되었습니다.</p>
              ) : (
                view.issues.map((issue) => (
                  <p key={issue} className="text-sm leading-7 text-amber-100/74">
                    {issue}
                  </p>
                ))
              )}
            </div>
          </FadeIn>
        </div>
      </section>
    </>
  );
}
