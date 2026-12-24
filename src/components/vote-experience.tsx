/* eslint-disable @next/next/no-img-element */

"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import {
  focalMmFromMultiplier,
  multiplierFromFocalMm,
} from "@/lib/quiz";
import {
  getIdentityError,
  normalizeIdentityFields,
  normalizeStudentIdInput,
} from "@/lib/identity-validation";
import { imageVariantSrc, imageVariantSrcSet } from "@/lib/image-variants";
import type { PublicPhoto, VoteView } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SubmittedVoteSnapshot {
  outingId: string | null;
  studentId: string;
  name: string;
  submittedAt: string;
  selectedPhotoIds: string[];
  answers: Record<string, { mm: string; multiplier: number }>;
}

function voteSnapshotStorageKey(
  outingId: string | null,
  studentId: string,
  name: string,
) {
  return `photo-battle:vote-submission:${outingId ?? "none"}:${studentId.toLowerCase()}::${name.toLowerCase()}`;
}

function shouldHandleVoteNavigationKey(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return true;
  }

  return !target.closest(
    [
      "input",
      "textarea",
      "select",
      "[contenteditable='true']",
      "[role='listbox']",
      "[role='dialog']",
      "[data-slot='select-trigger']",
      "[data-slot='select-content']",
      "[data-slot='popover-content']",
    ].join(", "),
  );
}

export function VoteExperience({ view }: { view: VoteView }) {
  const [studentId, setStudentId] = useState("");
  const [name, setName] = useState("");
  const [confirmedIdentity, setConfirmedIdentity] = useState<{
    studentId: string;
    name: string;
  } | null>(null);
  const [ballotPhotos, setBallotPhotos] = useState<PublicPhoto[]>([]);
  const [ballotMessage, setBallotMessage] = useState<string | null>(null);
  const [isLoadingBallot, setIsLoadingBallot] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activeQuizIndex, setActiveQuizIndex] = useState(0);
  const [selectedPhotoIds, setSelectedPhotoIds] = useState<string[]>([]);
  const [answers, setAnswers] = useState<
    Record<string, { mm: string; multiplier: number }>
  >({});
  const [submittedSnapshot, setSubmittedSnapshot] =
    useState<SubmittedVoteSnapshot | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const stripRef = useRef<HTMLDivElement | null>(null);
  const activeIndexRef = useRef(0);
  const normalizedIdentity = useMemo(
    () => normalizeIdentityFields(studentId, name),
    [name, studentId],
  );
  const strictIdentityError = useMemo(
    () => getIdentityError(normalizedIdentity.studentId, normalizedIdentity.name),
    [normalizedIdentity.name, normalizedIdentity.studentId],
  );
  const identityError = studentId || name ? strictIdentityError : null;
  const isSubmittedView = submittedSnapshot !== null;

  const identityReady = strictIdentityError === null;
  const identityConfirmed =
    confirmedIdentity?.studentId === normalizedIdentity.studentId &&
    confirmedIdentity?.name === normalizedIdentity.name;
  const visiblePhotos = identityConfirmed ? ballotPhotos : [];
  const activePhoto = visiblePhotos[activeIndex] ?? visiblePhotos[0] ?? null;
  const quizPhotoMap = useMemo(
    () => new Map(view.photos.map((photo) => [photo.id, photo])),
    [view.photos],
  );
  const activeQuestion =
    view.quizQuestions[activeQuizIndex] ?? view.quizQuestions[0] ?? null;
  const activeQuizPhoto = activeQuestion
    ? quizPhotoMap.get(activeQuestion.photoId) ?? null
    : null;
  const selectedSet = useMemo(() => new Set(selectedPhotoIds), [selectedPhotoIds]);
  const answeredQuizCount = useMemo(
    () =>
      view.quizQuestions.filter((question) => {
        const mm = Number(answers[question.id]?.mm);
        return Number.isFinite(mm) && mm > 0;
      }).length,
    [answers, view.quizQuestions],
  );

  const ready =
    view.configured &&
    view.isOpen &&
    !isSubmittedView &&
    identityConfirmed &&
    visiblePhotos.length >= 3 &&
    selectedPhotoIds.length === 3 &&
    view.quizQuestions.every((question) => {
      const mm = Number(answers[question.id]?.mm);
      return Number.isFinite(mm) && mm > 0;
    });

  useEffect(() => {
    if (!confirmedIdentity) {
      setBallotPhotos([]);
      setBallotMessage(null);
      setSelectedPhotoIds([]);
      setSubmittedSnapshot(null);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        setIsLoadingBallot(true);
        setBallotMessage(null);
        setMessage(null);
        setSubmittedSnapshot(null);

        const response = await fetch("/api/vote/ballot", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: confirmedIdentity.studentId,
            name: confirmedIdentity.name,
          }),
          signal: controller.signal,
        });
        const data = (await response.json()) as {
          error?: string;
          photos?: PublicPhoto[];
        };

        if (!response.ok) {
          throw new Error(data.error ?? "투표 후보를 불러오지 못했습니다.");
        }

        const nextPhotos = data.photos ?? [];
        setBallotPhotos(nextPhotos);
        setSelectedPhotoIds((current) =>
          current.filter((photoId) => nextPhotos.some((photo) => photo.id === photoId)),
        );
        setActiveIndex((current) =>
          nextPhotos.length === 0 ? 0 : Math.min(current, nextPhotos.length - 1),
        );

        if (nextPhotos.length < 3) {
          setBallotMessage(
            "본인 제출 사진을 제외한 뒤 남은 후보가 3장 미만이라 현재 투표를 진행할 수 없습니다.",
          );
          return;
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        const errorMessage =
          error instanceof Error
            ? error.message
            : "투표 후보를 불러오는 중 오류가 발생했습니다.";

        if (errorMessage === "이미 투표와 퀴즈를 제출했습니다.") {
          try {
            const stored = window.localStorage.getItem(
              voteSnapshotStorageKey(
                view.outing?.id ?? null,
                confirmedIdentity.studentId,
                confirmedIdentity.name,
              ),
            );

            if (stored) {
              const snapshot = JSON.parse(stored) as SubmittedVoteSnapshot;
              const photoMap = new Map(view.photos.map((photo) => [photo.id, photo]));
              const selectedPhotos = snapshot.selectedPhotoIds
                .map((photoId) => photoMap.get(photoId))
                .filter((photo): photo is PublicPhoto => Boolean(photo));

              setSubmittedSnapshot(snapshot);
              setBallotPhotos(selectedPhotos);
              setSelectedPhotoIds(snapshot.selectedPhotoIds);
              setAnswers(snapshot.answers);
              setActiveIndex(0);
              setBallotMessage(
                "이미 투표와 퀴즈를 제출했습니다. 아래는 이 브라우저에 저장된 제출 내역입니다.",
              );
              setMessage("투표와 퀴즈 제출이 완료되었습니다. 수정할 수 없습니다.");
              return;
            }
          } catch {
            // Ignore corrupted local snapshot and fall back to the server message.
          }
        }

        setBallotPhotos([]);
        setSelectedPhotoIds([]);
        setSubmittedSnapshot(null);
        setActiveIndex(0);
        setBallotMessage(errorMessage);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingBallot(false);
        }
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [confirmedIdentity, view.outing?.id, view.photos]);

  useEffect(() => {
    if (!confirmedIdentity) {
      return;
    }

    if (
      confirmedIdentity.studentId !== normalizedIdentity.studentId ||
      confirmedIdentity.name !== normalizedIdentity.name
    ) {
      setConfirmedIdentity(null);
      setBallotPhotos([]);
      setBallotMessage("입력 내용이 변경되었습니다. 완료를 다시 눌러 주세요.");
      setSelectedPhotoIds([]);
      setSubmittedSnapshot(null);
      setActiveIndex(0);
      setMessage(null);
    }
  }, [confirmedIdentity, normalizedIdentity.name, normalizedIdentity.studentId]);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    setActiveQuizIndex((current) => {
      if (view.quizQuestions.length === 0) {
        return 0;
      }

      return Math.min(current, view.quizQuestions.length - 1);
    });
  }, [view.quizQuestions.length]);

  useEffect(() => {
    function handleWindowKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      if (!shouldHandleVoteNavigationKey(event.target) || visiblePhotos.length <= 1) {
        return;
      }

      const direction =
        event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (direction === 0) {
        return;
      }

      const nextIndex = activeIndexRef.current + direction;
      if (nextIndex < 0 || nextIndex >= visiblePhotos.length) {
        return;
      }

      event.preventDefault();
      activeIndexRef.current = nextIndex;
      setActiveIndex(nextIndex);

      const nextItem = stripRef.current?.children.item(nextIndex);
      if (nextItem instanceof HTMLElement) {
        nextItem.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
          inline: "center",
        });
      }
    }

    window.addEventListener("keydown", handleWindowKeyDown);
    return () => {
      window.removeEventListener("keydown", handleWindowKeyDown);
    };
  }, [visiblePhotos.length]);

  function focusPhoto(index: number) {
    setActiveIndex(index);
    const nextItem = stripRef.current?.children.item(index);
    if (nextItem instanceof HTMLElement) {
      nextItem.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }

  function moveActive(direction: -1 | 1) {
    const next = activeIndex + direction;
    if (next < 0 || next >= visiblePhotos.length) {
      return;
    }

    focusPhoto(next);
  }

  function focusQuizQuestion(index: number) {
    setActiveQuizIndex(index);
  }

  function moveActiveQuiz(direction: -1 | 1) {
    const next = activeQuizIndex + direction;
    if (next < 0 || next >= view.quizQuestions.length) {
      return;
    }

    focusQuizQuestion(next);
  }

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
    if (!identityReady) {
      setMessage(strictIdentityError);
      return;
    }

    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/vote/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: normalizedIdentity.studentId,
            name: normalizedIdentity.name,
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

        const snapshot: SubmittedVoteSnapshot = {
          outingId: view.outing?.id ?? null,
          studentId: normalizedIdentity.studentId,
          name: normalizedIdentity.name,
          submittedAt: new Date().toISOString(),
          selectedPhotoIds,
          answers: Object.fromEntries(
            view.quizQuestions.map((question) => [
              question.id,
              {
                mm: answers[question.id]?.mm ?? "",
                multiplier: answers[question.id]?.multiplier ?? 0,
              },
            ]),
          ),
        };
        const photoMap = new Map(view.photos.map((photo) => [photo.id, photo]));
        const selectedPhotos = snapshot.selectedPhotoIds
          .map((photoId) => photoMap.get(photoId))
          .filter((photo): photo is PublicPhoto => Boolean(photo));

        window.localStorage.setItem(
          voteSnapshotStorageKey(
            snapshot.outingId,
            snapshot.studentId,
            snapshot.name,
          ),
          JSON.stringify(snapshot),
        );

        setSubmittedSnapshot(snapshot);
        setBallotPhotos(selectedPhotos);
        setSelectedPhotoIds(snapshot.selectedPhotoIds);
        setActiveIndex(0);
        setBallotMessage(
          "이미 투표와 퀴즈를 제출했습니다. 아래는 이 브라우저에 저장된 제출 내역입니다.",
        );
        setMessage(
          "투표와 퀴즈 제출이 완료되었습니다. 수정할 수 없습니다.",
        );
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "제출 중 오류가 발생했습니다.",
        );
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
      const nextMultiplier = Math.max(
        0.1,
        Number((base + direction * 0.1).toFixed(2)),
      );
      return {
        ...current,
        [questionId]: {
          mm: String(focalMmFromMultiplier(nextMultiplier)),
          multiplier: nextMultiplier,
        },
      };
    });
  }

  function confirmIdentity() {
    if (!identityReady) {
      setBallotMessage(strictIdentityError);
      setMessage(null);
      return;
    }

    setConfirmedIdentity({
      studentId: normalizedIdentity.studentId,
      name: normalizedIdentity.name,
    });
    setBallotMessage(null);
    setMessage(null);
  }

  return (
    <div className="grid gap-10">
      <section className="min-w-0 border border-white/10 bg-white/3 p-5 sm:p-8">
        <div className="flex flex-col gap-3 border-b border-white/10 pb-6">
          <div>
            <h2 className="text-3xl font-semibold text-white">1. 학번/이름</h2>
            <p className="mt-2 text-sm text-white/64">
              학번과 이름을 입력한 뒤 완료를 누르면 본인 제출 사진이 자동으로 제외됩니다.
            </p>
          </div>
        </div>

        <div className="mt-8 grid gap-4 md:max-w-3xs">
          <Input
            value={studentId}
            onChange={(event) =>
              setStudentId(normalizeStudentIdInput(event.target.value))
            }
            placeholder="학번"
            inputMode="numeric"
            maxLength={8}
            disabled={isSubmittedView}
          />
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="이름"
            disabled={isSubmittedView}
          />
        </div>
        {identityError ? (
          <p className="mt-4 text-sm text-amber-200/72">{identityError}</p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            disabled={!identityReady || isLoadingBallot || isSubmittedView}
            onClick={confirmIdentity}
          >
            {isLoadingBallot ? "후보 불러오는 중..." : "완료"}
          </Button>
          {identityConfirmed ? (
            <p className="text-sm text-white/64">입력이 확인되었습니다.</p>
          ) : null}
        </div>

        {ballotMessage ? (
          <p className="mt-4 text-sm text-white/64">{ballotMessage}</p>
        ) : null}
      </section>

      <section className="min-w-0 border border-white/10 bg-white/3 p-5 sm:p-8">
        <div className="flex flex-col gap-3 border-b border-white/10 pb-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-3xl font-semibold text-white">2. 투표</h2>
              <p className="mt-2 text-sm text-white/64">
                본인 사진을 제외한 후보 중 가장 잘 찍은 사진 3장을 선택하세요.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-white/68">
              <span>선택 완료 {selectedPhotoIds.length} / 3</span>
            </div>
          </div>
        </div>

        <article className="mt-6 overflow-hidden rounded-b-4xl border border-white/10 bg-white/3">
          <div className="grid gap-0">
            <div className="bg-black">
              {activePhoto ? (
                <>
                  <div className="flex h-120 items-center justify-center bg-[#767676] px-2 py-2 sm:h-160 sm:px-3 sm:py-3">
                    <img
                      src={imageVariantSrc(activePhoto.imageSrc, 1280)}
                      srcSet={imageVariantSrcSet(activePhoto.imageSrc)}
                      sizes="(min-width: 640px) min(100vw, 960px), 100vw"
                      decoding="async"
                      alt={activePhoto.title}
                      className="h-full w-auto max-w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 px-4 py-4 text-sm text-white/62 sm:px-6">
                    <span>
                      사진 {activeIndex + 1} / {visiblePhotos.length}
                    </span>
                    <div className="flex items-center gap-2">
                      {isSubmittedView ? (
                        <span className="rounded-full border border-[#efe2c7] bg-[#efe2c7] px-3 py-2 text-sm text-black">
                          제출한 사진
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={`rounded-full ${activePhoto && selectedSet.has(activePhoto.id)
                              ? "border-[#efe2c7] bg-[#efe2c7] text-black hover:bg-[#efe2c7]"
                              : "border-white/15 bg-white/8 text-white hover:bg-white/12"
                            }`}
                          onClick={() => togglePhoto(activePhoto.id)}
                        >
                          {selectedSet.has(activePhoto.id) ? "선택됨" : "현재 사진 선택"}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full text-white/72 hover:text-white"
                        onClick={() => moveActive(-1)}
                        disabled={visiblePhotos.length === 0 || activeIndex === 0}
                      >
                        ←
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full text-white/72 hover:text-white"
                        onClick={() => moveActive(1)}
                        disabled={
                          visiblePhotos.length === 0 ||
                          activeIndex === visiblePhotos.length - 1
                        }
                      >
                        →
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-120 items-center justify-center px-6 text-center text-sm text-white/52 sm:h-160">
                  학번과 이름을 입력하고 완료를 누르면 투표 후보가 여기에 표시됩니다.
                </div>
              )}
            </div>
          </div>

          {visiblePhotos.length > 0 ? (
            <div className="border-t border-white/8 px-4 py-4 sm:px-6">
              <div
                ref={stripRef}
                className="flex min-w-0 gap-3 overflow-x-auto scroll-smooth"
              >
                {visiblePhotos.map((photo, index) => {
                  const isActive = index === activeIndex;
                  const isSelected = selectedSet.has(photo.id);

                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => focusPhoto(index)}
                      className={`relative shrink-0 overflow-hidden rounded-[1.4rem] border text-left transition ${isActive
                          ? "border-white/40"
                          : isSelected
                            ? "border-[#efe2c7]/70"
                            : "border-white/10"
                        }`}
                    >
                      <img
                        src={imageVariantSrc(photo.imageSrc, 640)}
                        loading="lazy"
                        decoding="async"
                        alt={photo.title}
                        className="h-28 w-40 object-cover sm:h-32 sm:w-48"
                      />
                      {isSelected ? (
                        <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-3 py-2">
                          <p className="text-sm font-medium text-[#efe2c7]">
                            선택됨
                          </p>
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </article>

        <div className="mt-5 flex flex-wrap gap-2 text-sm text-white/62">
          {selectedPhotoIds.length > 0 ? (
            selectedPhotoIds.map((photoId) => {
              const index = visiblePhotos.findIndex((photo) => photo.id === photoId);
              return (
                <Button
                  key={photoId}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="border-[#efe2c7]/70 text-[#efe2c7] hover:bg-[#efe2c7]/10"
                  onClick={() => focusPhoto(Math.max(index, 0))}
                >
                  사진 {index + 1}
                </Button>
              );
            })
          ) : (
            <p>아직 선택한 사진이 없습니다.</p>
          )}
        </div>
      </section>

      <section className="min-w-0 border border-white/10 bg-white/3 p-5 sm:p-8">
        <div className="flex flex-col gap-3 border-b border-white/10 pb-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-3xl font-semibold text-white">3. 퀴즈</h2>
              <p className="mt-2 text-sm text-white/64">
                초점거리(mm) 또는 휴대폰 카메라 기준 배율(1배율: 24mm) 중 편한 방식으로 입력하세요.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm text-white/68">
              <span>입력 완료 {answeredQuizCount} / {view.quizQuestions.length}</span>
            </div>
          </div>
        </div>

        <article className="mt-6 overflow-hidden rounded-b-4xl border border-white/10 bg-white/3">
          {activeQuestion ? (
            <>
              <div className="bg-black">
                {activeQuizPhoto ? (
                  <div className="flex h-120 items-center justify-center bg-[#767676] px-2 py-2 sm:h-160 sm:px-3 sm:py-3">
                    <img
                      src={imageVariantSrc(activeQuizPhoto.imageSrc, 1280)}
                      srcSet={imageVariantSrcSet(activeQuizPhoto.imageSrc)}
                      sizes="(min-width: 640px) min(100vw, 960px), 100vw"
                      decoding="async"
                      alt={`퀴즈 ${activeQuestion.order}`}
                      className="h-full w-auto max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="flex h-120 items-center justify-center px-6 text-center text-sm text-white/52 sm:h-160">
                    이 문항에 연결된 사진을 찾을 수 없습니다.
                  </div>
                )}
              </div>

              <div className="border-t border-white/8 px-4 py-4 sm:px-6 sm:py-6">
                <div className="flex flex-col gap-4 border-b border-white/8 pb-5 sm:flex-row sm:items-end sm:justify-between">
                  <h3 className="text-2xl font-semibold text-white">
                    위 사진의 화각은?
                  </h3>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full text-white/72 hover:text-white"
                      onClick={() => moveActiveQuiz(-1)}
                      disabled={activeQuizIndex === 0}
                    >
                      ←
                    </Button>
                    <span className="min-w-20 text-center text-sm text-white/62">
                      {activeQuizIndex + 1} / {view.quizQuestions.length}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="rounded-full text-white/72 hover:text-white"
                      onClick={() => moveActiveQuiz(1)}
                      disabled={activeQuizIndex === view.quizQuestions.length - 1}
                    >
                      →
                    </Button>
                  </div>
                </div>

                <div className="mt-5 flex flex-row items-end gap-4 md:gap-12">
                  <label className="grid w-28 shrink-0 gap-2">
                    <span className="text-xs uppercase tracking-widest text-white/80">
                      초점거리
                    </span>
                    <div className="relative">
                      <Input
                        className="pr-8"
                        inputMode="decimal"
                        step="0.1"
                        placeholder="예: 24"
                        value={answers[activeQuestion.id]?.mm ?? ""}
                        disabled={isSubmittedView}
                        onChange={(event) =>
                          setMm(activeQuestion.id, event.target.value)
                        }
                      />
                      <span className="absolute top-1/2 right-4 -translate-y-1/2 text-sm text-white/80">
                        mm
                      </span>
                    </div>
                  </label>

                  <div className="grid w-40 shrink-0 gap-2">
                    <span className="text-xs uppercase tracking-widest text-white/80">
                      배율
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="iconNarrow"
                        className="rounded-2xl px-0 text-lg"
                        disabled={isSubmittedView}
                        onClick={() => stepMultiplier(activeQuestion.id, -1)}
                      >
                        -
                      </Button>
                      <div className="flex h-12 flex-1 items-center justify-center rounded-[1.2rem] border border-white/10 bg-white/4 px-2 sm:px-4 text-center text-sm text-white">
                        {(answers[activeQuestion.id]?.multiplier ?? 1).toFixed(2)}x
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="iconNarrow"
                        className="rounded-2xl px-0 text-lg"
                        disabled={isSubmittedView}
                        onClick={() => stepMultiplier(activeQuestion.id, 1)}
                      >
                        +
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex h-72 items-center justify-center px-6 text-center text-sm text-white/52">
              아직 표시할 퀴즈 문항이 없습니다.
            </div>
          )}

          {view.quizQuestions.length > 0 ? (
            <div className="border-t border-white/8 px-4 py-4 sm:px-6">
              <div className="flex min-w-0 gap-3 overflow-x-auto scroll-smooth">
                {view.quizQuestions.map((question, index) => {
                  const photo = quizPhotoMap.get(question.photoId);
                  const isActive = index === activeQuizIndex;
                  const hasAnswer = Number(answers[question.id]?.mm) > 0;

                  return (
                    <button
                      key={question.id}
                      type="button"
                      onClick={() => focusQuizQuestion(index)}
                      className={`relative shrink-0 overflow-hidden rounded-[1.4rem] border text-left transition ${isActive
                          ? "border-white/40"
                          : hasAnswer
                            ? "border-[#efe2c7]/70"
                            : "border-white/10"
                        }`}
                    >
                      {photo ? (
                        <img
                          src={imageVariantSrc(photo.imageSrc, 640)}
                          loading="lazy"
                          decoding="async"
                          alt={`퀴즈 ${question.order}`}
                          className="h-28 w-40 object-cover sm:h-32 sm:w-48"
                        />
                      ) : (
                        <div className="flex h-28 w-40 items-center justify-center bg-white/6 px-4 text-center text-xs text-white/52 sm:h-32 sm:w-48">
                          사진 없음
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-3 py-2">
                        <p className="text-sm font-medium text-white">
                          Q{question.order}
                        </p>
                        <p className="text-xs text-white/62">
                          {hasAnswer ? "입력 완료" : "입력 전"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </article>
      </section>

      <section className="min-w-0 border border-white/10 bg-white/3 p-5 sm:p-8">
        <div className="flex flex-col gap-3 border-b border-white/10 pb-6">
          <div>
            <h2 className="text-3xl font-semibold text-white">4. 제출</h2>
            <p className="mt-2 text-sm text-white/64">
              사진 3장 선택과 퀴즈 3문항 입력이 모두 끝나면 제출할 수 있습니다.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={isPending || !ready}
            onClick={submit}
          >
            {isPending ? "제출 중..." : "제출"}
          </Button>
          {!view.configured ? (
            <p className="text-sm text-amber-200/72">
              환경 변수 구성이 끝나야 실제 제출이 동작합니다.
            </p>
          ) : null}
          {!view.isOpen ? (
            <p className="text-sm text-amber-200/72">
              지금은 제출 기간이 아닙니다.
            </p>
          ) : null}
          {message ? <p className="text-sm text-white/72">{message}</p> : null}
        </div>
      </section>
    </div>
  );
}
