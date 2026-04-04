/* eslint-disable @next/next/no-img-element */

"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState, useTransition } from "react";

import {
  focalMmFromMultiplier,
  multiplierFromFocalMm,
  PHONE_BASE_FOCAL_MM,
} from "@/lib/quiz";
import type { VoteView } from "@/lib/types";

export function VoteExperience({ view }: { view: VoteView }) {
  const [studentId, setStudentId] = useState("");
  const [name, setName] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [answers, setAnswers] = useState<
    Record<string, { mm: string; multiplier: number }>
  >({});
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const activePhoto = view.photos[activeIndex] ?? view.photos[0];

  const ready =
    view.configured &&
    view.isOpen &&
    studentId.trim() &&
    name.trim() &&
    selectedPhotoIds.length === 3 &&
    view.quizQuestions.every((question) => {
      const mm = Number(answers[question.id]?.mm);
      return Number.isFinite(mm) && mm > 0;
    });

  const selectedSet = useMemo(() => new Set(selectedPhotoIds), [selectedPhotoIds]);

  function togglePhoto(photoId: string) {
    setSelectedPhotoIds((current) => {
      if (current.includes(photoId)) {
        return current.filter((id) => id !== photoId);
      }

      if (current.length >= 3) {
        return current;
      }

      return [...current, photoId];
    });
  }

  function submit() {
    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/vote/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            name,
            selectedPhotoIds,
            quizAnswersInput: view.quizQuestions.map((question) => ({
              questionId: question.id,
              guessedMm: Number(answers[question.id]?.mm),
              guessedMultiplier: answers[question.id]?.multiplier ?? 0,
            })),
          }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(data.error ?? "제출에 실패했습니다.");
        }

        setMessage("투표와 퀴즈 제출이 완료되었습니다. 이 phase에서는 재수정할 수 없습니다.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "제출 중 오류가 발생했습니다.");
      }
    });
  }

  function setMm(questionId: string, rawValue: string) {
    if (rawValue === "") {
      setAnswers((current) => ({
        ...current,
        [questionId]: { mm: "", multiplier: 1 },
      }));
      return;
    }

    const mm = Number(rawValue);
    if (!Number.isFinite(mm) || mm <= 0) {
      return;
    }

    setAnswers((current) => ({
      ...current,
      [questionId]: {
        mm: rawValue,
        multiplier: multiplierFromFocalMm(mm),
      },
    }));
  }

  function stepMultiplier(questionId: string, direction: -1 | 1) {
    setAnswers((current) => {
      const base = current[questionId]?.multiplier ?? 1;
      const nextMultiplier = Math.max(0.1, Number((base + direction * 0.1).toFixed(2)));
      return {
        ...current,
        [questionId]: {
          mm: String(focalMmFromMultiplier(nextMultiplier)),
          multiplier: nextMultiplier,
        },
      };
    });
  }

  return (
    <div className="grid gap-10">
      <section className="grid gap-8 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
        <div className="overflow-hidden rounded-[34px] border border-white/10 bg-black shadow-[0_30px_120px_rgba(0,0,0,0.38)]">
          <div className="relative aspect-[16/10] overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.img
                key={activePhoto.id}
                src={activePhoto.imageSrc}
                alt={activePhoto.title}
                className="absolute inset-0 h-full w-full object-cover"
                initial={{ opacity: 0.2, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0.2, scale: 0.98 }}
                transition={{ duration: 0.45 }}
              />
            </AnimatePresence>
            <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.08),rgba(0,0,0,0.62))]" />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-6 py-6 sm:px-8">
              <div>
                <p className="text-xs uppercase tracking-[0.28em] text-white/46">
                  {activePhoto.focalLabel}
                </p>
                <p className="mt-2 text-2xl font-semibold text-white">{activePhoto.title}</p>
                <p className="mt-2 max-w-lg text-sm leading-6 text-white/64">
                  {activePhoto.statement}
                </p>
              </div>
              <button
                type="button"
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  selectedSet.has(activePhoto.id)
                    ? "border-[#efe2c7] bg-[#efe2c7] text-black"
                    : "border-white/15 bg-white/8 text-white"
                }`}
                onClick={() => togglePhoto(activePhoto.id)}
              >
                {selectedSet.has(activePhoto.id) ? "선택됨" : "이 사진 선택"}
              </button>
            </div>
          </div>
          <div className="grid gap-3 border-t border-white/8 px-4 py-4 sm:grid-cols-3 sm:px-6">
            {view.photos.map((photo, index) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setActiveIndex(index)}
                className={`flex items-center gap-3 rounded-[18px] border px-3 py-3 text-left transition ${
                  index === activeIndex
                    ? "border-white/30 bg-white/10"
                    : "border-white/8 bg-white/[0.03] hover:bg-white/[0.06]"
                }`}
              >
                <img src={photo.imageSrc} alt={photo.title} className="h-14 w-14 rounded-xl object-cover" />
                <span className="text-sm text-white/68">{photo.title}</span>
              </button>
            ))}
          </div>
        </div>

        <aside className="grid gap-6">
          <section className="rounded-[28px] border border-white/10 bg-white/[0.03] p-6">
            <p className="eyebrow">Voting</p>
            <h2 className="mt-3 text-2xl font-semibold text-white">사진 3개 고르기</h2>
            <p className="mt-3 text-sm leading-6 text-white/62">
              총 3장의 사진만 선택할 수 있습니다. 선택한 사진은 오른쪽 버튼과 하단 썸네일에서 언제든 확인됩니다.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {selectedPhotoIds.length === 0 ? (
                <span className="text-sm text-white/45">아직 선택된 사진이 없습니다.</span>
              ) : (
                selectedPhotoIds.map((photoId) => (
                  <span key={photoId} className="rounded-full border border-white/10 bg-white/8 px-3 py-1.5 text-sm text-white/78">
                    {photoId.slice(0, 8)}
                  </span>
                ))
              )}
            </div>
          </section>

          <section className="rounded-[28px] border border-white/10 bg-white/[0.03] p-6">
            <p className="eyebrow">Identity</p>
            <div className="mt-4 grid gap-4">
              <input className="field" value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="학번" />
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="이름" />
            </div>
          </section>
        </aside>
      </section>

      <section className="rounded-[32px] border border-white/10 bg-white/[0.03] p-6 sm:p-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Focal Quiz</p>
            <h2 className="mt-3 text-3xl font-semibold text-white">3문항 숫자 입력</h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-white/58">
            입력 단위는 풀프레임 환산 초점거리(mm) 또는 휴대폰 24mm 기준 배율(x)입니다. 채점은 mm 절대차가 아니라 화각 차이로 계산됩니다.
          </p>
        </div>
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {view.quizQuestions.map((question) => (
            <label key={question.id} className="grid gap-3 rounded-[24px] border border-white/10 bg-black/30 p-5">
              <span className="text-sm font-medium text-white">{question.prompt}</span>
              <div className="grid gap-3">
                <div className="grid gap-2">
                  <span className="text-xs uppercase tracking-[0.2em] text-white/42">
                    Focal Length
                  </span>
                  <div className="relative">
                    <input
                      className="field pr-16"
                      inputMode="decimal"
                      step="0.1"
                      placeholder="예: 35"
                      value={answers[question.id]?.mm ?? ""}
                      onChange={(event) => setMm(question.id, event.target.value)}
                    />
                    <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm text-white/42">
                      mm
                    </span>
                  </div>
                </div>
                <div className="grid gap-2">
                  <span className="text-xs uppercase tracking-[0.2em] text-white/42">
                    Phone Zoom (24mm = 1.00x)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/6 text-lg text-white transition hover:bg-white/12"
                      onClick={() => stepMultiplier(question.id, -1)}
                    >
                      -
                    </button>
                    <div className="field flex-1 text-center">
                      {(answers[question.id]?.multiplier ?? 1).toFixed(2)}x
                    </div>
                    <button
                      type="button"
                      className="flex h-12 w-12 items-center justify-center rounded-full border border-white/10 bg-white/6 text-lg text-white transition hover:bg-white/12"
                      onClick={() => stepMultiplier(question.id, 1)}
                    >
                      +
                    </button>
                  </div>
                  <p className="text-xs text-white/42">
                    0.1x 단위 증감 · 기준 화각 {PHONE_BASE_FOCAL_MM}mm
                  </p>
                </div>
              </div>
            </label>
          ))}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <button type="button" className="cta-primary" disabled={isPending || !ready} onClick={submit}>
            {isPending ? "제출 중..." : "투표와 퀴즈 제출"}
          </button>
          {!view.configured ? (
            <p className="text-sm text-amber-200/72">환경 변수 구성이 끝나야 실제 제출이 동작합니다.</p>
          ) : null}
          {!view.isOpen ? (
            <p className="text-sm text-amber-200/72">현재 phase에서는 제출이 잠겨 있습니다.</p>
          ) : null}
          {message ? <p className="text-sm text-white/72">{message}</p> : null}
        </div>
      </section>
    </div>
  );
}
