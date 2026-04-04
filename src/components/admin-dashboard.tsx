/* eslint-disable @next/next/no-img-element */

"use client";

import { useMemo, useState, useTransition } from "react";

import type {
  AdminDashboardView,
  OutingSchedule,
  OutingSummary,
  PublishedResultsPayload,
} from "@/lib/types";

const EMPTY_OUTING_FORM: OutingSchedule & {
  id?: string | null;
  slug?: string | null;
  title: string;
  description: string;
} = {
  id: null,
  slug: "",
  title: "",
  description: "",
  submissionStartAt: "",
  submissionEndAt: "",
  reviewStartAt: "",
  reviewEndAt: "",
  votingStartAt: "",
  votingEndAt: "",
  resultsStartAt: "",
  resultsEndAt: "",
};

function outingToForm(outing: OutingSummary | null) {
  if (!outing) {
    return EMPTY_OUTING_FORM;
  }

  return {
    id: outing.id,
    slug: outing.slug,
    title: outing.title,
    description: outing.description,
    submissionStartAt: outing.submissionStartAt?.slice(0, 16) ?? "",
    submissionEndAt: outing.submissionEndAt?.slice(0, 16) ?? "",
    reviewStartAt: outing.reviewStartAt?.slice(0, 16) ?? "",
    reviewEndAt: outing.reviewEndAt?.slice(0, 16) ?? "",
    votingStartAt: outing.votingStartAt?.slice(0, 16) ?? "",
    votingEndAt: outing.votingEndAt?.slice(0, 16) ?? "",
    resultsStartAt: outing.resultsStartAt?.slice(0, 16) ?? "",
    resultsEndAt: outing.resultsEndAt?.slice(0, 16) ?? "",
  };
}

export function AdminDashboard({ view }: { view: AdminDashboardView }) {
  const [activeOutingId, setActiveOutingId] = useState(
    view.settings.activeOutingId ?? view.activeOuting?.id ?? "",
  );
  const [notices, setNotices] = useState(view.settings.notices.join("\n"));
  const [outingForm, setOutingForm] = useState(
    outingToForm(view.activeOuting ?? view.outings[0] ?? null),
  );
  const [selectedQuiz, setSelectedQuiz] = useState(
    view.quizQuestions.map((question) => question.photoId),
  );
  const [preview, setPreview] = useState<PublishedResultsPayload | null>(
    view.preparedResults,
  );
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const approvedCropFree = useMemo(
    () =>
      view.photos.filter(
        (photo) => photo.reviewStatus === "approved" && photo.cropFree,
      ),
    [view.photos],
  );

  function switchOuting(value: string) {
    setActiveOutingId(value);
    if (value === "__new__") {
      setOutingForm(EMPTY_OUTING_FORM);
      return;
    }

    const target = view.outings.find((outing) => outing.id === value) ?? null;
    setOutingForm(outingToForm(target));
  }

  function saveSettings() {
    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/admin/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activeOutingId:
              activeOutingId === "__new__" ? null : activeOutingId || null,
            notices: notices
              .split("\n")
              .map((entry) => entry.trim())
              .filter(Boolean),
            outing: {
              ...outingForm,
              submissionStartAt: outingForm.submissionStartAt
                ? new Date(outingForm.submissionStartAt).toISOString()
                : null,
              submissionEndAt: outingForm.submissionEndAt
                ? new Date(outingForm.submissionEndAt).toISOString()
                : null,
              reviewStartAt: outingForm.reviewStartAt
                ? new Date(outingForm.reviewStartAt).toISOString()
                : null,
              reviewEndAt: outingForm.reviewEndAt
                ? new Date(outingForm.reviewEndAt).toISOString()
                : null,
              votingStartAt: outingForm.votingStartAt
                ? new Date(outingForm.votingStartAt).toISOString()
                : null,
              votingEndAt: outingForm.votingEndAt
                ? new Date(outingForm.votingEndAt).toISOString()
                : null,
              resultsStartAt: outingForm.resultsStartAt
                ? new Date(outingForm.resultsStartAt).toISOString()
                : null,
              resultsEndAt: outingForm.resultsEndAt
                ? new Date(outingForm.resultsEndAt).toISOString()
                : null,
            },
          }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(data.error ?? "출사 설정 저장에 실패했습니다.");
        }
        setMessage(
          "출사와 phase 일정을 저장했습니다. 새로고침하면 자동 phase 계산이 즉시 반영됩니다.",
        );
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "출사 설정 저장에 실패했습니다.",
        );
      }
    });
  }

  function saveReview(
    photoId: string,
    payload: {
      reviewStatus: string;
      cropFree: boolean;
      quizCandidate: boolean;
    },
  ) {
    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/admin/review/photo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ photoId, ...payload }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(data.error ?? "검수 저장에 실패했습니다.");
        }
        setMessage(
          "사진 검수 상태를 저장했습니다. 새로고침하면 최신 목록을 다시 읽습니다.",
        );
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "검수 저장에 실패했습니다.",
        );
      }
    });
  }

  function saveQuizSelection() {
    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/admin/quiz/select", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ photoIds: selectedQuiz }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(data.error ?? "퀴즈 사진 선택 저장에 실패했습니다.");
        }
        setMessage("현재 활성 출사 기준으로 퀴즈 사진 3장을 저장했습니다.");
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "퀴즈 사진 저장에 실패했습니다.",
        );
      }
    });
  }

  function prepareResults() {
    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/admin/results/prepare", {
          method: "POST",
        });
        const data = (await response.json()) as PublishedResultsPayload & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "결과 집계에 실패했습니다.");
        }
        setPreview(data);
        setMessage("현재 활성 출사 기준으로 집계 미리보기를 생성했습니다.");
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "결과 집계에 실패했습니다.",
        );
      }
    });
  }

  function publishResults() {
    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/admin/results/publish", {
          method: "POST",
        });
        const data = (await response.json()) as PublishedResultsPayload & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "결과 공개에 실패했습니다.");
        }
        setPreview(data);
        setMessage("현재 활성 출사 결과를 공개용 스냅샷으로 저장했습니다.");
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "결과 공개에 실패했습니다.",
        );
      }
    });
  }

  return (
    <div className="grid gap-10">
      <section className="grid gap-8 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <article className="rounded-[32px] border border-white/10 bg-white/[0.03] p-6">
          <p className="eyebrow">Outings</p>
          <h2 className="mt-3 text-3xl font-semibold text-white">
            활성 출사와 자동 phase 일정
          </h2>
          <div className="mt-6 grid gap-4">
            <label className="grid gap-2">
              <span className="text-sm text-white/62">현재 전면에 노출할 출사</span>
              <select
                className="field"
                value={activeOutingId || ""}
                onChange={(event) => switchOuting(event.target.value)}
              >
                {view.outings.map((outing) => (
                  <option key={outing.id} value={outing.id}>
                    {outing.title} · {outing.slug}
                  </option>
                ))}
                <option value="__new__">새 출사 만들기</option>
              </select>
            </label>
            {view.activeOuting ? (
              <div className="rounded-[22px] border border-white/8 bg-black/30 px-4 py-4 text-sm text-white/68">
                <p className="font-medium text-white">{view.activeOuting.title}</p>
                <p className="mt-2">
                  자동 판정 phase: {view.activeOuting.resolvedPhase}
                </p>
              </div>
            ) : null}
            <textarea
              className="field min-h-44 resize-y"
              value={notices}
              onChange={(event) => setNotices(event.target.value)}
              placeholder="공지사항은 줄바꿈 기준으로 나뉩니다."
            />
          </div>
        </article>

        <article className="rounded-[32px] border border-white/10 bg-white/[0.03] p-6">
          <p className="eyebrow">Schedule Editor</p>
          <h2 className="mt-3 text-3xl font-semibold text-white">
            출사 항목과 phase 기간
          </h2>
          <div className="mt-6 grid gap-4">
            <input
              className="field"
              value={outingForm.title}
              onChange={(event) =>
                setOutingForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              placeholder="출사 이름"
            />
            <input
              className="field"
              value={outingForm.slug ?? ""}
              onChange={(event) =>
                setOutingForm((current) => ({
                  ...current,
                  slug: event.target.value,
                }))
              }
              placeholder="slug (비우면 이름으로 자동 생성)"
            />
            <textarea
              className="field min-h-24 resize-y"
              value={outingForm.description}
              onChange={(event) =>
                setOutingForm((current) => ({
                  ...current,
                  description: event.target.value,
                }))
              }
              placeholder="출사 설명"
            />
            <PhaseDateGrid outingForm={outingForm} setOutingForm={setOutingForm} />
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                className="cta-primary"
                disabled={isPending || !outingForm.title}
                onClick={saveSettings}
              >
                출사/일정 저장
              </button>
              <button
                type="button"
                className="cta-secondary"
                onClick={() => {
                  setActiveOutingId("__new__");
                  setOutingForm(EMPTY_OUTING_FORM);
                }}
              >
                새 출사 폼 비우기
              </button>
            </div>
          </div>
        </article>
      </section>

      <section className="grid gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Review Queue</p>
            <h2 className="mt-3 text-3xl font-semibold text-white">
              활성 출사 사진 검수
            </h2>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              className="cta-secondary"
              disabled={isPending}
              onClick={prepareResults}
            >
              결과 미리보기
            </button>
            <button
              type="button"
              className="cta-primary"
              disabled={isPending}
              onClick={publishResults}
            >
              결과 Publish
            </button>
          </div>
        </div>

        <article className="rounded-[32px] border border-white/10 bg-white/[0.03] p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Quiz</p>
              <h2 className="mt-3 text-3xl font-semibold text-white">
                퀴즈 사진 3장 고정
              </h2>
            </div>
            <button
              type="button"
              className="cta-secondary"
              disabled={isPending}
              onClick={saveQuizSelection}
            >
              퀴즈 선택 저장
            </button>
          </div>
          <div className="mt-6 grid gap-3">
            {approvedCropFree.length === 0 ? (
              <p className="text-sm text-white/58">
                승인 + 크롭없음 사진이 아직 없습니다.
              </p>
            ) : (
              approvedCropFree.map((photo) => {
                const checked = selectedQuiz.includes(photo.id);
                return (
                  <label
                    key={photo.id}
                    className="flex items-center justify-between gap-4 rounded-[20px] border border-white/8 bg-black/30 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-medium text-white">{photo.name}</p>
                      <p className="text-sm text-white/54">
                        {photo.originalFilename} · {photo.focalLabel}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedQuiz((current) =>
                          checked
                            ? current.filter((id) => id !== photo.id)
                            : current.length >= 3
                              ? current
                              : [...current, photo.id],
                        )
                      }
                    />
                  </label>
                );
              })
            )}
          </div>
        </article>

        {view.photos.map((photo) => (
          <PhotoReviewCard key={photo.id} photo={photo} onSave={saveReview} />
        ))}
      </section>

      {preview ? (
        <section className="rounded-[32px] border border-white/10 bg-white/[0.03] p-6">
          <p className="eyebrow">Prepared Results</p>
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            {preview.awards.map((award) => (
              <article
                key={award.slot}
                className="rounded-[24px] border border-white/8 bg-black/30 p-5"
              >
                <p className="text-xs uppercase tracking-[0.24em] text-white/42">
                  {award.title}
                </p>
                <p className="mt-3 text-2xl font-semibold text-white">
                  {award.winnerName}
                </p>
                <p className="mt-2 text-sm text-white/56">
                  {award.winnerStudentId}
                </p>
                <p className="mt-4 text-sm text-white/72">{award.scoreLabel}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {message ? <p className="text-sm text-white/72">{message}</p> : null}
      {view.issues.length > 0 ? (
        <div className="grid gap-2">
          {view.issues.map((issue) => (
            <p key={issue} className="text-sm text-amber-200/74">
              {issue}
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function PhaseDateGrid({
  outingForm,
  setOutingForm,
}: {
  outingForm: typeof EMPTY_OUTING_FORM;
  setOutingForm: React.Dispatch<React.SetStateAction<typeof EMPTY_OUTING_FORM>>;
}) {
  const fields: Array<{
    key: keyof OutingSchedule;
    label: string;
  }> = [
    { key: "submissionStartAt", label: "제출 시작" },
    { key: "submissionEndAt", label: "제출 종료" },
    { key: "reviewStartAt", label: "검수 시작" },
    { key: "reviewEndAt", label: "검수 종료" },
    { key: "votingStartAt", label: "투표 시작" },
    { key: "votingEndAt", label: "투표 종료" },
    { key: "resultsStartAt", label: "결과 시작" },
    { key: "resultsEndAt", label: "결과 종료" },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((field) => (
        <label key={field.key} className="grid gap-2">
          <span className="text-sm text-white/62">{field.label}</span>
          <input
            className="field"
            type="datetime-local"
            value={(outingForm[field.key] as string) || ""}
            onChange={(event) =>
              setOutingForm((current) => ({
                ...current,
                [field.key]: event.target.value,
              }))
            }
          />
        </label>
      ))}
    </div>
  );
}

function PhotoReviewCard({
  photo,
  onSave,
}: {
  photo: AdminDashboardView["photos"][number];
  onSave: (
    photoId: string,
    payload: { reviewStatus: string; cropFree: boolean; quizCandidate: boolean },
  ) => void;
}) {
  const [reviewStatus, setReviewStatus] = useState(photo.reviewStatus);
  const [cropFree, setCropFree] = useState(photo.cropFree);
  const [quizCandidate, setQuizCandidate] = useState(photo.quizCandidate);

  return (
    <article className="grid gap-5 rounded-[32px] border border-white/10 bg-white/[0.03] p-5 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <div className="grid gap-3 sm:grid-cols-2">
        <img
          src={photo.originalPreviewUrl}
          alt={photo.originalFilename}
          className="aspect-[4/3] w-full rounded-[24px] object-cover"
        />
        <img
          src={photo.publicPreviewUrl}
          alt={`${photo.originalFilename} public`}
          className="aspect-[4/3] w-full rounded-[24px] object-cover"
        />
      </div>
      <div className="grid gap-4">
        <div>
          <p className="text-xs uppercase tracking-[0.24em] text-white/42">
            {photo.studentId}
          </p>
          <h3 className="mt-2 text-2xl font-semibold text-white">{photo.name}</h3>
          <p className="mt-2 text-sm text-white/56">
            {photo.originalFilename} · {photo.cameraLabel} · {photo.focalLabel}
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            className="field"
            value={reviewStatus}
            onChange={(e) =>
              setReviewStatus(e.target.value as typeof reviewStatus)
            }
          >
            <option value="pending">pending</option>
            <option value="approved">approved</option>
            <option value="rejected">rejected</option>
          </select>
          <label className="flex items-center gap-3 rounded-[18px] border border-white/8 px-4 py-3 text-sm text-white/74">
            <input
              type="checkbox"
              checked={cropFree}
              onChange={(e) => setCropFree(e.target.checked)}
            />
            크롭 없음
          </label>
          <label className="flex items-center gap-3 rounded-[18px] border border-white/8 px-4 py-3 text-sm text-white/74">
            <input
              type="checkbox"
              checked={quizCandidate}
              onChange={(e) => setQuizCandidate(e.target.checked)}
            />
            퀴즈 후보
          </label>
        </div>
        <button
          type="button"
          className="cta-secondary w-fit"
          onClick={() =>
            onSave(photo.id, {
              reviewStatus,
              cropFree,
              quizCandidate,
            })
          }
        >
          검수 저장
        </button>
      </div>
    </article>
  );
}
