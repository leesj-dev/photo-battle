/* oxlint-disable nextjs/no-img-element */

import { PhotoGallery } from "@/components/photo-gallery";
import { formatAverageQuizError } from "@/lib/quiz";
import { imageVariantSrc, imageVariantSrcSet } from "@/lib/image-variants";
import type { GalleryPhoto, QuizRankingResult, ResultPhoto, ResultsParticipant, ResultsView } from "@/lib/types";

const RESULTS_IMAGE_BACKGROUND =
  "bg-[radial-gradient(circle_at_top,rgba(255,255,255,0.08),transparent_40%),linear-gradient(135deg,#080808,#1a1a1a)]";

/** PhotoGallery는 클라이언트 컴포넌트라서 넘긴 값이 브라우저로 전송된다. 학번은 빼고 넘긴다. */
function toGalleryPhoto(photo: ResultPhoto): GalleryPhoto {
  return {
    id: photo.id,
    publicToken: photo.publicToken,
    imageSrc: photo.imageSrc,
    title: photo.title,
    statement: photo.statement,
    accent: photo.accent,
    focalLabel: photo.focalLabel,
    photographerName: photo.photographerName,
  };
}

function formatQuizGuess(value: number | null) {
  return value === null ? "-" : `${Math.round(value)}mm`;
}

function medalForRank(index: number) {
  if (index === 0) {
    return "🥇";
  }

  if (index === 1) {
    return "🥈";
  }

  return "";
}

function findQuizAwardRows(view: ResultsView) {
  const quizAwards = view.awards.filter((award) => award.category === "quiz");
  const quizRankingMap = new Map(
    view.quizRanking.map((entry) => [entry.studentId, entry] as const),
  );

  return quizAwards
    .map((award) => ({
      award,
      ranking: quizRankingMap.get(award.winnerStudentId) ?? null,
    }))
    .filter(
      (entry): entry is { award: (typeof quizAwards)[number]; ranking: QuizRankingResult } =>
        Boolean(entry.ranking),
    );
}

function ParticipantRosterPanel({
  title,
  people,
}: {
  title: string;
  people: ResultsParticipant[];
}) {
  return (
    <article className="min-w-0 pt-6">
      <div className="flex items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold text-white">{title}</h3>
        </div>
        <p className="shrink-0 text-right text-3xl font-semibold text-white">
          {people.length}
          <span className="ml-1 text-sm font-medium text-white/48">명</span>
        </p>
      </div>

      {people.length > 0 ? (
        <div className="mt-5 max-h-92 overflow-y-auto pr-1">
          <ul className="grid grid-cols-2 gap-x-5 gap-y-3 sm:grid-cols-3">
            {people.map((person) => (
              <li
                key={person.personId}
                className="border-b border-white/8 pb-3"
              >
                <p className="truncate text-sm font-medium text-white/90">{person.name}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="mt-4 text-sm text-white/50">표시할 참여자 정보가 없습니다.</p>
      )}
    </article>
  );
}

export function ResultsBoard({ view }: { view: ResultsView }) {
  if (!view.published) {
    return (
      <section className="rounded-[34px] border border-white/10 bg-white/3 p-8 text-white/72">
        <p className="eyebrow">결과</p>
        <h2 className="mt-4 text-3xl font-semibold text-white">아직 발표 전입니다</h2>
      </section>
    );
  }

  const voteAwards = view.awards.filter((award) => award.category === "vote");
  const quizAwardRows = findQuizAwardRows(view);
  const quizPhotoById = new Map(view.quizPhotos.map((photo) => [photo.id, photo] as const));

  return (
    <div className="grid grid-cols-1 gap-10">
      <section className="min-w-0 border border-white/10 bg-white/3 p-5 sm:p-8">
        <div className="border-b border-white/10 pb-6">
          <h2 className="text-3xl font-semibold text-white">1. 참여 현황</h2>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1fr)] lg:gap-0">
          <div className="min-w-0 lg:pr-6">
            <ParticipantRosterPanel
              title="사진 출품자"
              people={view.photoSubmitters}
            />
          </div>
          <div
            aria-hidden="true"
            className="hidden bg-white/10 lg:block"
          />
          <div className="min-w-0 lg:pl-6">
            <ParticipantRosterPanel
              title="투표자"
              people={view.voters}
            />
          </div>
        </div>
      </section>

      <section className="min-w-0 border border-white/10 bg-white/3 p-5 sm:p-8">
        <div className="border-b border-white/10 pb-6">
          <h2 className="text-3xl font-semibold text-white">2. 투표</h2>
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          {voteAwards.map((award, index) => (
            <article
              key={award.slot}
              className="overflow-hidden border border-white/10 bg-white/3"
            >
              {award.photo ? (
                <div
                  className={`flex h-80 items-center justify-center sm:h-96 ${RESULTS_IMAGE_BACKGROUND}`}
                >
                  <img
                    src={imageVariantSrc(award.photo.imageSrc, 1280)}
                    srcSet={imageVariantSrcSet(award.photo.imageSrc)}
                    sizes="min(100vw, 576px)"
                    decoding="async"
                    alt={award.photo.title}
                    className="h-full w-auto max-w-full object-contain"
                  />
                </div>
              ) : (
                <div className={`aspect-16/10 ${RESULTS_IMAGE_BACKGROUND}`} />
              )}
              <div className="space-y-2 px-6 py-6">
                <h3 className="flex items-center gap-1.5 text-3xl font-semibold text-white">
                  <span>{medalForRank(index)}</span>
                  <span>{award.winnerName}</span>
                </h3>
                <p className="text-base text-white/74">{award.scoreLabel}</p>
                {award.secondaryScoreLabel ? (
                  <p className="text-sm text-white/56">{award.secondaryScoreLabel}</p>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="min-w-0 border border-white/10 bg-white/3 p-5 sm:p-8">
        <div className="border-b border-white/10 pb-6">
          <h2 className="text-3xl font-semibold text-white">3. 퀴즈</h2>
        </div>

        {view.quizQuestions.length > 0 && quizAwardRows.length > 0 ? (
          <div className="mt-6 overflow-x-auto">
            <table className="min-w-full border-collapse text-left text-sm text-white">
              <thead>
                <tr className="border-b border-white/10">
                  <th className="w-40 px-4 py-4">
                    <span className="sr-only">순위</span>
                  </th>
                  {view.quizQuestions.map((question) => {
                    const photo = quizPhotoById.get(question.photoId);
                    return (
                      <th key={question.id} className="min-w-40 px-3 py-4">
                        {photo ? (
                          <img
                            src={imageVariantSrc(photo.imageSrc, 640)}
                            loading="lazy"
                            decoding="async"
                            alt={photo.title}
                            className="mx-auto block h-auto max-h-60 w-auto max-w-60 object-contain"
                          />
                        ) : (
                          <div className="py-8 text-center text-white/40">-</div>
                        )}
                      </th>
                    );
                  })}
                  <th className="w-32 px-4 py-4 text-right text-white/60">평균 오차</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-white/10">
                  <th className="px-4 py-4 font-medium text-lg text-white/72">정답</th>
                  {view.quizQuestions.map((question) => (
                    <td key={question.id} className="px-3 py-4 text-center text-white/86">
                      {question.answerMm}mm
                    </td>
                  ))}
                  <td className="px-4 py-4 text-right text-white/40">-</td>
                </tr>

                {quizAwardRows.map(({ award, ranking }, index) => (
                  <tr key={award.slot} className="border-b border-white/10 last:border-b-0">
                    <th className="px-4 py-4 align-top">
                      <p className="mt-1 flex items-center gap-1.5 text-xl font-semibold text-white">
                        {medalForRank(index)}
                        <span>{award.winnerName}</span>
                      </p>
                    </th>
                    {view.quizQuestions.map((question) => {
                      const answer = ranking.answers.find(
                        (entry) => entry.questionId === question.id,
                      );
                      return (
                        <td key={question.id} className="px-3 py-4 text-center text-white/86">
                          {formatQuizGuess(answer?.guessedMm ?? null)}
                        </td>
                      );
                    })}
                    <td className="px-4 py-4 text-right text-white/86">
                      {formatAverageQuizError(
                        ranking.totalError,
                        view.quizQuestions.length,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-6 text-sm text-white/60">표시할 퀴즈 결과가 없습니다.</p>
        )}
      </section>

      <PhotoGallery
        photos={view.photos.map(toGalleryPhoto)}
        title="4. 전체 사진"
      />
    </div>
  );
}
