/* eslint-disable @next/next/no-img-element */

"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";

import { ResultsBoard } from "@/components/results-board";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateTimePicker } from "@/components/ui/date-time-picker";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { imageVariantSrc, imageVariantSrcSet } from "@/lib/image-variants";
import type {
  AdminDashboardView,
  AdminPhotoEntry,
  OutingSchedule,
  OutingMode,
  OutingSummary,
  PublishedResultsPayload,
  ResultsParticipant,
  ResultsView,
  ResultPhoto,
  ReviewStatus,
} from "@/lib/types";
import { formatAverageQuizError } from "@/lib/quiz";
import {
  formatKstDateTimeInput,
  formatMinuteDateTimeInAppTimeZone,
  parseKstDateTimeInput,
} from "@/lib/utils";

type OutingForm = OutingSchedule & {
  mode: OutingMode;
  id?: string | null;
  slug?: string | null;
  title: string;
  description: string;
};

type ReviewDraft = Pick<
  AdminPhotoEntry,
  "reviewStatus" | "cropFree" | "quizCandidate"
>;

type PhotoSaveState = {
  status: "idle" | "queued" | "saving" | "saved" | "error";
  message?: string;
};

function createEmptyOutingForm(): OutingForm {
  return {
    mode: "competition",
    submissionEndAt: "",
    id: null,
    slug: "",
    title: "",
    description: "",
    submissionStartAt: "",
    reviewStartAt: "",
    votingStartAt: "",
    resultsStartAt: "",
  };
}

function toUtcDateTimeInputValue(value: string | null | undefined) {
  return formatKstDateTimeInput(value);
}

function toIsoDateTime(value: string | null | undefined) {
  return parseKstDateTimeInput(value)?.toISOString() ?? null;
}

function outingToForm(outing: OutingSummary | null): OutingForm {
  if (!outing) {
    return createEmptyOutingForm();
  }

  return {
    mode: outing.mode,
    submissionEndAt: toUtcDateTimeInputValue(outing.submissionEndAt),
    id: outing.id,
    slug: outing.slug,
    title: outing.title,
    description: outing.description,
    submissionStartAt: toUtcDateTimeInputValue(outing.submissionStartAt),
    reviewStartAt: toUtcDateTimeInputValue(outing.reviewStartAt),
    votingStartAt: toUtcDateTimeInputValue(outing.votingStartAt),
    resultsStartAt: toUtcDateTimeInputValue(outing.resultsStartAt),
  };
}

function normalizeOutingForm(form: OutingForm) {
  return {
    mode: form.mode,
    submissionEndAt: form.submissionEndAt || "",
    id: form.id ?? null,
    slug: form.slug?.trim() ?? "",
    title: form.title.trim(),
    description: form.description.trim(),
    submissionStartAt: form.submissionStartAt || "",
    reviewStartAt: form.reviewStartAt || "",
    votingStartAt: form.votingStartAt || "",
    resultsStartAt: form.resultsStartAt || "",
  };
}

function createReviewDraft(photo: AdminPhotoEntry): ReviewDraft {
  return {
    reviewStatus: photo.reviewStatus,
    cropFree: photo.cropFree,
    quizCandidate: photo.quizCandidate,
  };
}

function normalizeReviewDraft(draft: ReviewDraft): ReviewDraft {
  if (!draft.cropFree) {
    return {
      ...draft,
      quizCandidate: false,
    };
  }

  return draft;
}

function areReviewDraftsEqual(a: ReviewDraft, b: ReviewDraft) {
  return (
    a.reviewStatus === b.reviewStatus &&
    a.cropFree === b.cropFree &&
    a.quizCandidate === b.quizCandidate
  );
}

function formatAdminCapturedAt(value: string | null | undefined) {
  return formatMinuteDateTimeInAppTimeZone(value);
}

function formatAdminPersonLabel(person: Pick<ResultsParticipant, "name">) {
  return person.name;
}

function formatAdminPersonList(people: Array<Pick<ResultsParticipant, "personId" | "name">>) {
  if (people.length === 0) {
    return "-";
  }

  return people.map((person) => person.name).join(", ");
}

function normalizeAdminFocalLabel(value: string | null | undefined) {
  if (!value) {
    return "정보 없음";
  }

  return value.replace(/\s*eq$/i, "").trim() || "정보 없음";
}

function shouldHandleReviewNavigationKey(target: EventTarget | null) {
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

function buildAdminResultsPreviewView(
  preview: PublishedResultsPayload,
  activeOuting: OutingSummary | null,
): ResultsView {
  return {
    configured: true,
    published: true,
    currentPhase: "results",
    outing: activeOuting,
    phaseLabel: "결과 발표 미리보기",
    summary: preview.summary,
    voters: preview.voters,
    photoSubmitters: preview.photoSubmitters,
    photos: preview.photos,
    quizPhotos: preview.quizPhotos,
    quizQuestions: preview.quizQuestions,
    quizRanking: preview.quizRanking,
    awards: preview.awards,
    issues: [],
  };
}

export function AdminDashboard({ view }: { view: AdminDashboardView }) {
  const galleryMode = view.activeOuting?.mode === "gallery";
  const initialOutingForm = outingToForm(view.activeOuting ?? view.outings[0] ?? null);
  const initialSavedActiveOutingId =
    view.settings.activeOutingId ?? view.activeOuting?.id ?? "";
  const [photos, setPhotos] = useState(() => view.photos);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [activeOutingId, setActiveOutingId] = useState(
    initialSavedActiveOutingId,
  );
  const [outingForm, setOutingForm] = useState(initialOutingForm);
  const [savedOutingForm, setSavedOutingForm] = useState(initialOutingForm);
  const [savedActiveOutingId, setSavedActiveOutingId] = useState(
    initialSavedActiveOutingId,
  );
  const [preview, setPreview] = useState<PublishedResultsPayload | null>(
    view.preparedResults,
  );
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [photoSaveStates, setPhotoSaveStates] = useState<
    Record<string, PhotoSaveState>
  >(() =>
    Object.fromEntries(view.photos.map((photo) => [photo.id, { status: "idle" }])),
  );
  const activePhotoIndexRef = useRef(0);
  const reviewStripRef = useRef<HTMLDivElement | null>(null);
  const reviewInFlightRef = useRef<Record<string, boolean>>({});
  const reviewQueuedRef = useRef<Record<string, ReviewDraft | null>>({});
  const previewRefreshInFlightRef = useRef(false);
  const previewRefreshQueuedRef = useRef(false);
  const persistedReviewRef = useRef<Record<string, ReviewDraft>>(
    Object.fromEntries(
      view.photos.map((photo) => [photo.id, createReviewDraft(photo)]),
    ),
  );

  const reviewCounts = useMemo(
    () => ({
      pending: photos.filter((photo) => photo.reviewStatus === "pending").length,
      approved: photos.filter((photo) => photo.reviewStatus === "approved").length,
      rejected: photos.filter((photo) => photo.reviewStatus === "rejected").length,
    }),
    [photos],
  );
  const hasOutingChanges =
    JSON.stringify(normalizeOutingForm(outingForm)) !==
    JSON.stringify(normalizeOutingForm(savedOutingForm));
  const hasActiveOutingChange = activeOutingId !== savedActiveOutingId;
  const hasPendingSettingsChange = hasOutingChanges || hasActiveOutingChange;
  const activePhoto = photos[activePhotoIndex] ?? photos[0] ?? null;
  const previewPhotoMap = useMemo(
    () => new Map((preview?.photos ?? []).map((photo) => [photo.id, photo] as const)),
    [preview],
  );
  const resultsPreviewView = useMemo(
    () =>
      preview
        ? buildAdminResultsPreviewView(preview, view.activeOuting ?? view.outings[0] ?? null)
        : null,
    [preview, view.activeOuting, view.outings],
  );

  useEffect(() => {
    setActivePhotoIndex((current) =>
      photos.length === 0 ? 0 : Math.min(current, photos.length - 1),
    );
  }, [photos.length]);

  useEffect(() => {
    activePhotoIndexRef.current = activePhotoIndex;
  }, [activePhotoIndex]);

  useEffect(() => {
    function handleWindowKeyDown(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }

      if (!shouldHandleReviewNavigationKey(event.target) || photos.length <= 1) {
        return;
      }

      const direction =
        event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (direction === 0) {
        return;
      }

      const nextIndex = activePhotoIndexRef.current + direction;
      if (nextIndex < 0 || nextIndex >= photos.length) {
        return;
      }

      event.preventDefault();
      activePhotoIndexRef.current = nextIndex;
      setActivePhotoIndex(nextIndex);

      const nextItem = reviewStripRef.current?.children.item(nextIndex);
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
  }, [photos.length]);

  function switchOuting(value: string) {
    setActiveOutingId(value);
    if (value === "__new__") {
      const emptyForm = createEmptyOutingForm();
      setOutingForm(emptyForm);
      setSavedOutingForm(emptyForm);
      return;
    }

    const target = view.outings.find((outing) => outing.id === value) ?? null;
    const nextForm = outingToForm(target);
    setOutingForm(nextForm);
    setSavedOutingForm(nextForm);
  }

  function saveSettings() {
    if (!outingForm.title.trim()) {
      setMessage("출사 이름을 입력한 뒤 저장해 주세요.");
      return;
    }

    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/admin/settings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            activeOutingId:
              activeOutingId === "__new__" ? null : activeOutingId || null,
            outing: {
              ...outingForm,
              title: outingForm.title.trim(),
              slug: outingForm.slug?.trim() ?? "",
              submissionEndAt: toIsoDateTime(outingForm.submissionEndAt),
              submissionStartAt: toIsoDateTime(outingForm.submissionStartAt),
              reviewStartAt: toIsoDateTime(outingForm.reviewStartAt),
              votingStartAt: toIsoDateTime(outingForm.votingStartAt),
              resultsStartAt: toIsoDateTime(outingForm.resultsStartAt),
            },
          }),
        });
        const data = (await response.json()) as {
          error?: string;
          outingId?: string;
        };
        if (!response.ok) {
          throw new Error(data.error ?? "출사 설정 저장에 실패했습니다.");
        }
        const persistedOutingId = data.outingId ?? outingForm.id ?? null;
        const nextActiveOutingId =
          activeOutingId === "__new__"
            ? (persistedOutingId ?? "")
            : activeOutingId || persistedOutingId || "";
        const nextOutingForm: OutingForm = {
          ...outingForm,
          id: persistedOutingId,
          title: outingForm.title.trim(),
          slug: outingForm.slug?.trim() ?? "",
          description: outingForm.description.trim(),
        };

        setActiveOutingId(nextActiveOutingId);
        setOutingForm(nextOutingForm);
        setSavedOutingForm(nextOutingForm);
        setSavedActiveOutingId(nextActiveOutingId);
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "출사 설정 저장에 실패했습니다.",
        );
      }
    });
  }

  function deleteCurrentOuting() {
    if (!outingForm.id) {
      return;
    }

    const label = outingForm.title || outingForm.slug || "이 출사";
    if (
      !window.confirm(
        `${label} 출사를 삭제합니다. 제출 사진, 검수 상태, 투표, 퀴즈, 결과 데이터도 함께 삭제됩니다.`,
      )
    ) {
      return;
    }

    startTransition(async () => {
      try {
        setMessage(null);
        const response = await fetch("/api/admin/outings/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ outingId: outingForm.id }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(data.error ?? "출사 삭제에 실패했습니다.");
        }

        window.location.assign("/admin");
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "출사 삭제에 실패했습니다.",
        );
      }
    });
  }

  function setPhotoSaveState(photoId: string, nextState: PhotoSaveState) {
    setPhotoSaveStates((current) => ({
      ...current,
      [photoId]: nextState,
    }));
  }

  async function flushQueuedPhotoSave(photoId: string) {
    if (reviewInFlightRef.current[photoId]) {
      return;
    }

    const queuedDraft = reviewQueuedRef.current[photoId];
    if (!queuedDraft) {
      return;
    }

    reviewQueuedRef.current[photoId] = null;
    if (areReviewDraftsEqual(queuedDraft, persistedReviewRef.current[photoId])) {
      setPhotoSaveState(photoId, { status: "saved", message: "저장됨" });
      return;
    }

    reviewInFlightRef.current[photoId] = true;
    setPhotoSaveState(photoId, { status: "saving", message: "저장 중..." });

    try {
      const response = await fetch("/api/admin/review/photo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoId, ...queuedDraft }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(data.error ?? "검수 저장에 실패했습니다.");
      }

      persistedReviewRef.current[photoId] = queuedDraft;
      setPhotoSaveState(photoId, { status: "saved", message: "자동 저장됨" });
      void refreshPreparedResults({ silent: true });
    } catch (error) {
      setPhotoSaveState(photoId, {
        status: "error",
        message:
          error instanceof Error ? error.message : "검수 저장에 실패했습니다.",
      });
    } finally {
      reviewInFlightRef.current[photoId] = false;
    }

    if (reviewQueuedRef.current[photoId]) {
      void flushQueuedPhotoSave(photoId);
    }
  }

  function updatePhotoReviewDraft(
    photoId: string,
    patch: Partial<ReviewDraft>,
  ) {
    let nextDraft: ReviewDraft | null = null;

    setPhotos((current) =>
      current.map((photo) => {
        if (photo.id !== photoId) {
          return photo;
        }

        const normalizedDraft = normalizeReviewDraft({
          ...createReviewDraft(photo),
          ...patch,
        });
        nextDraft = normalizedDraft;
        return {
          ...photo,
          ...normalizedDraft,
        };
      }),
    );

    if (!nextDraft) {
      return;
    }

    reviewQueuedRef.current[photoId] = nextDraft;
    setPhotoSaveState(photoId, {
      status: reviewInFlightRef.current[photoId] ? "queued" : "saving",
      message: reviewInFlightRef.current[photoId]
        ? "변경 반영 대기 중..."
        : "저장 중...",
    });
    void flushQueuedPhotoSave(photoId);
  }

  function focusPhoto(index: number) {
    setActivePhotoIndex(index);
    const nextItem = reviewStripRef.current?.children.item(index);
    if (nextItem instanceof HTMLElement) {
      nextItem.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
        inline: "center",
      });
    }
  }

  function moveActivePhoto(direction: -1 | 1) {
    const nextIndex = activePhotoIndex + direction;
    if (nextIndex < 0 || nextIndex >= photos.length) {
      return;
    }

    focusPhoto(nextIndex);
  }

  async function refreshPreparedResults(options?: { silent?: boolean }) {
    if (galleryMode) return;
    if (previewRefreshInFlightRef.current) {
      previewRefreshQueuedRef.current = true;
      return false;
    }

    previewRefreshInFlightRef.current = true;
    let success = false;

    try {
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
      setPreviewError(null);
      if (!options?.silent) {
        setMessage("현재 출사 기준 집계 결과를 갱신했습니다.");
      }
      success = true;
    } catch (error) {
      const nextError =
        error instanceof Error ? error.message : "결과 집계에 실패했습니다.";
      setPreviewError(nextError);
      if (!options?.silent) {
        setMessage(nextError);
      }
    } finally {
      previewRefreshInFlightRef.current = false;
    }

    if (previewRefreshQueuedRef.current) {
      previewRefreshQueuedRef.current = false;
      void refreshPreparedResults({ silent: true });
    }

    return success;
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
        setPreviewError(null);
        setMessage("결과가 공개되었습니다.");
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
        <article className="rounded-4xl border border-white/10 bg-white/3 p-6">
          <h2 className="text-3xl font-semibold text-white">
            현재 출사
          </h2>
          <div className="mt-6 grid gap-4">
            <label className="grid gap-2">
              <Select
                value={activeOutingId || ""}
                onValueChange={switchOuting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="출사를 선택하세요" />
                </SelectTrigger>
                <SelectContent>
                  {view.outings.map((outing) => (
                    <SelectItem key={outing.id} value={outing.id}>
                      {outing.title} · {outing.slug}
                    </SelectItem>
                  ))}
                  <SelectItem value="__new__">새 출사 만들기</SelectItem>
                </SelectContent>
              </Select>
            </label>
            {view.activeOuting ? (
              <div className="rounded-[22px] border border-white/8 bg-black/30 px-4 py-4 text-sm text-white/68">
                <p className="font-medium text-white">{view.activeOuting.title}</p>
                <p className="mt-2">
                  운영 방식: {view.activeOuting.mode === "gallery" ? "갤러리형" : "경연형"}
                </p>
              </div>
            ) : null}
          </div>
        </article>

        <article className="rounded-4xl border border-white/10 bg-white/3 p-6">
          <h2 className="text-3xl font-semibold text-white">
            출사 정보
          </h2>
          <div className="mt-6 grid gap-4">
            <Input
              value={outingForm.title}
              onChange={(event) =>
                setOutingForm((current) => ({
                  ...current,
                  title: event.target.value,
                }))
              }
              placeholder="출사 이름"
            />
            <Input
              value={outingForm.slug ?? ""}
              onChange={(event) =>
                setOutingForm((current) => ({
                  ...current,
                  slug: event.target.value,
                }))
              }
              placeholder="slug (비우면 이름으로 자동 생성)"
            />
            <label className="grid gap-2">
              <span className="text-sm text-white/62">운영 방식</span>
              <Select value={outingForm.mode} onValueChange={(mode: OutingMode) => setOutingForm((current) => ({ ...current, mode }))}>
                <SelectTrigger aria-label="운영 방식"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="competition">경연형</SelectItem>
                  <SelectItem value="gallery">갤러리형</SelectItem>
                </SelectContent>
              </Select>
              <span className="text-sm text-white/46">
                {outingForm.mode === "gallery" ? "사진을 제출하면 바로 갤러리에 공개됩니다. 마감 후에도 감상할 수 있습니다." : "사진 제출 → 검수 → 투표·퀴즈 → 결과 발표로 진행합니다."}
              </span>
            </label>
            <PhaseDateGrid outingForm={outingForm} setOutingForm={setOutingForm} />
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={isPending || !hasPendingSettingsChange}
                onClick={saveSettings}
              >
                저장
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setActiveOutingId("__new__");
                  const emptyForm = createEmptyOutingForm();
                  setOutingForm(emptyForm);
                  setSavedOutingForm(emptyForm);
                }}
              >
                비우기
              </Button>
              {outingForm.id ? (
                <Button
                  type="button"
                  variant="destructive"
                  disabled={isPending}
                  onClick={deleteCurrentOuting}
                >
                  삭제
                </Button>
              ) : null}
            </div>
          </div>
        </article>
      </section>

      <section className="grid gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-3xl font-semibold text-white">
            출사 사진 검수
          </h2>
        </div>

        <article className="overflow-hidden rounded-b-4xl border border-white/10 bg-white/3">
          <div className="grid gap-0">
            <div className="bg-black">
              {activePhoto ? (
                <>
                  <div className="flex h-120 items-center justify-center bg-[#767676] px-2 py-2 sm:h-160 sm:px-3 sm:py-3">
                    <img
                      src={imageVariantSrc(activePhoto.previewSrc, 1280)}
                      srcSet={imageVariantSrcSet(activePhoto.previewSrc)}
                      sizes="(min-width: 640px) min(100vw, 960px), 100vw"
                      decoding="async"
                      alt={activePhoto.originalFilename}
                      className="h-full w-auto max-w-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 px-4 py-4 text-sm text-white/62 sm:px-6">
                    <div className="flex flex-wrap gap-3">
                      <span>
                        사진 {activePhotoIndex + 1} / {photos.length}
                      </span>
                      <span>대기 {reviewCounts.pending}</span>
                      <span>승인 {reviewCounts.approved}</span>
                      <span>반려 {reviewCounts.rejected}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full text-white/72 hover:text-white"
                        onClick={() => moveActivePhoto(-1)}
                        disabled={photos.length === 0 || activePhotoIndex === 0}
                      >
                        ←
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="rounded-full text-white/72 hover:text-white"
                        onClick={() => moveActivePhoto(1)}
                        disabled={
                          photos.length === 0 || activePhotoIndex === photos.length - 1
                        }
                      >
                        →
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-120 items-center justify-center px-6 text-center text-sm text-white/52 sm:h-160">
                  현재 활성 출사에 검수할 사진이 없습니다.
                </div>
              )}
            </div>

            <div className="grid content-start gap-5 border-t border-white/8 p-5 sm:p-6">
              {activePhoto ? (
                <PhotoReviewInspector
                  galleryMode={galleryMode}
                  photo={activePhoto}
                  onReviewStatusChange={(reviewStatus) =>
                    updatePhotoReviewDraft(activePhoto.id, { reviewStatus })
                  }
                  onCropFreeChange={(cropFree) =>
                    updatePhotoReviewDraft(activePhoto.id, { cropFree })
                  }
                  onQuizCandidateChange={(quizCandidate) =>
                    updatePhotoReviewDraft(activePhoto.id, { quizCandidate })
                  }
                />
              ) : null}
            </div>
          </div>

          {photos.length > 0 ? (
            <div className="border-t border-white/8 px-4 py-4 sm:px-6">
              <div
                ref={reviewStripRef}
                className="flex min-w-0 gap-3 overflow-x-auto scroll-smooth"
              >
                {photos.map((photo, index) => {
                  const saveState = photoSaveStates[photo.id]?.status ?? "idle";
                  const isActive = index === activePhotoIndex;
                  return (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => focusPhoto(index)}
                      className={`relative shrink-0 overflow-hidden rounded-[1.4rem] border text-left transition ${isActive
                        ? "border-white/40"
                        : photo.reviewStatus === "approved"
                          ? "border-emerald-200/30"
                          : photo.reviewStatus === "rejected"
                            ? "border-rose-200/30"
                            : "border-white/10"
                        }`}
                    >
                      <img
                        src={imageVariantSrc(photo.previewSrc, 640)}
                        loading="lazy"
                        decoding="async"
                        alt={photo.originalFilename}
                        className="h-28 w-40 object-cover sm:h-32 sm:w-48"
                      />
                      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/90 to-transparent px-3 py-2">
                        <p className="truncate text-sm font-medium text-white">
                          {photo.name}
                        </p>
                        <p className="mt-1 text-[11px] text-white/68">
                          {!galleryMode && photo.quizCandidate ? "퀴즈 후보" : ""}
                          {saveState === "saving" ? " · 저장 중" : ""}
                          {saveState === "queued" ? " · 반영 대기" : ""}
                          {saveState === "error" ? " · 저장 실패" : ""}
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

      {!galleryMode ? <section className="rounded-4xl border border-white/10 bg-white/3 p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="mt-3 text-3xl font-semibold text-white">
            결과 확인
          </h2>
          <div className="flex flex-wrap items-center gap-3">
            {preview ? (
              <p className="text-sm text-white/56">
                최근 집계 {formatAdminCapturedAt(preview.generatedAt)}
              </p>
            ) : null}
            <Button
              type="button"
              disabled={isPending}
              onClick={publishResults}
            >
              결과 Publish
            </Button>
          </div>
        </div>

        {preview ? (
          <div className="mt-6 grid gap-6">
            <AdminResultsDetailSection title="1. 투표">
              {preview.voteRanking.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-left text-sm text-white">
                    <thead>
                      <tr className="border-b border-white/10 text-white/56">
                        <th className="px-4 py-3 font-medium">순위</th>
                        <th className="px-4 py-3 font-medium">사진</th>
                        <th className="px-4 py-3 font-medium">출품자</th>
                        <th className="px-4 py-3 font-medium">선택한 사람 수</th>
                        <th className="px-4 py-3 font-medium">선택한 사람</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.voteRanking.map((entry, index) => (
                        <tr
                          key={entry.photoId}
                          className="border-b border-white/8 align-top last:border-b-0"
                        >
                          <td className="px-4 py-4 text-white/72">{index + 1}</td>
                          <td className="px-4 py-4 text-white/82">
                            <AdminResultPhotoCell photo={previewPhotoMap.get(entry.photoId)} />
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-white/86">
                            {formatAdminPersonLabel(entry)}
                          </td>
                          <td className="px-4 py-4 whitespace-nowrap text-white/82">
                            {entry.selectedBy.length}
                          </td>
                          <td className="px-4 py-4 text-white/82">
                            {formatAdminPersonList(entry.selectedBy)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-white/62">표시할 투표 순위가 없습니다.</p>
              )}
            </AdminResultsDetailSection>

            <AdminResultsDetailSection title="2. 퀴즈">
              {preview.quizRanking.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full border-collapse text-left text-sm text-white">
                    <thead>
                      <tr className="border-b border-white/10 text-white/56">
                        <th className="px-4 py-3 font-medium">순위</th>
                        <th className="px-4 py-3 font-medium">이름</th>
                        {preview.quizQuestions.map((question) => (
                          <th key={question.id} className="px-4 py-3 font-medium">
                            Q{question.order}
                          </th>
                        ))}
                        <th className="px-4 py-3 font-medium text-right">평균 오차</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.quizRanking.map((entry, index) => (
                        <tr
                          key={entry.personId}
                          className="border-b border-white/8 last:border-b-0"
                        >
                          <td className="px-4 py-4 text-white/72">{index + 1}</td>
                          <td className="px-4 py-4 whitespace-nowrap text-white/86">
                            {formatAdminPersonLabel(entry)}
                          </td>
                          {preview.quizQuestions.map((question) => {
                            const answer = entry.answers.find(
                              (item) => item.questionId === question.id,
                            );
                            return (
                              <td key={question.id} className="px-4 py-4 text-white/82">
                                {answer?.guessedMm === null || answer?.guessedMm === undefined
                                  ? "-"
                                  : `${Math.round(answer.guessedMm)}mm`}
                              </td>
                            );
                          })}
                          <td className="px-4 py-4 text-right text-white/82">
                            {formatAverageQuizError(
                              entry.totalError,
                              preview.quizQuestions.length,
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-white/62">표시할 퀴즈 순위가 없습니다.</p>
              )}
            </AdminResultsDetailSection>
          </div>
        ) : (
          <p className="mt-6 text-sm text-white/62">
            아직 집계할 결과가 없습니다.
          </p>
        )}

        {previewError ? (
          <p className="mt-4 text-sm text-amber-200/74">{previewError}</p>
        ) : null}
      </section> : null}

      {resultsPreviewView && !galleryMode ? (
        <section className="rounded-4xl border border-white/10 bg-white/3 p-6">
          <h2 className="text-3xl font-semibold text-white">
            Publish 화면 미리보기
          </h2>
          <div className="mt-6">
            <ResultsBoard view={resultsPreviewView} />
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
  outingForm: OutingForm;
  setOutingForm: React.Dispatch<React.SetStateAction<OutingForm>>;
}) {
  const fields: Array<{
    key: keyof OutingSchedule;
    label: string;
  }> = outingForm.mode === "gallery" ? [
    { key: "submissionStartAt", label: "제출 시작" },
    { key: "submissionEndAt", label: "제출 마감 (선택)" },
  ] : [
      { key: "submissionStartAt", label: "제출 시작" },
      { key: "reviewStartAt", label: "검수 시작" },
      { key: "votingStartAt", label: "투표 시작" },
      { key: "resultsStartAt", label: "결과 시작" },
    ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((field) => (
        <label key={field.key} className="grid gap-2">
          <span className="text-sm text-white/62">{field.label}</span>
          <DateTimePicker
            value={(outingForm[field.key] as string) || ""}
            onChange={(value) =>
              setOutingForm((current) => ({
                ...current,
                [field.key]: value,
              }))
            }
          />
        </label>
      ))}
    </div>
  );
}

function AdminResultsDetailSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-3xl border border-white/8 bg-black/20 p-5">
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function AdminResultPhotoCell({ photo }: { photo: ResultPhoto | undefined }) {
  return (
    <div>
      {photo ? (
        <img
          src={imageVariantSrc(photo.imageSrc, 640)}
          loading="lazy"
          decoding="async"
          alt={photo.title}
          className="block max-h-28 max-w-36 object-contain"
        />
      ) : (
        <div className="text-xs text-white/42">사진 없음</div>
      )}
    </div>
  );
}

function PhotoReviewInspector({
  galleryMode = false,
  photo,
  onReviewStatusChange,
  onCropFreeChange,
  onQuizCandidateChange,
}: {
  galleryMode?: boolean;
  photo: AdminDashboardView["photos"][number];
  onReviewStatusChange: (reviewStatus: ReviewStatus) => void;
  onCropFreeChange: (cropFree: boolean) => void;
  onQuizCandidateChange: (quizCandidate: boolean) => void;
}) {
  const specs = buildPhotoSpecs(photo);
  const quizCandidateLocked = !photo.cropFree;

  return (
    <>
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest text-white/80">
              {photo.studentId}
            </p>
            <h3 className="text-2xl font-semibold text-white">{photo.name}</h3>
          </div>
          <div className="flex items-center gap-3 text-sm text-white/56">
            <span>{formatAdminCapturedAt(photo.capturedAt)}</span>
            <a
              href={photo.originalUrl}
              target="_blank"
              rel="noreferrer"
              className="text-white/80 underline underline-offset-4 hover:text-white"
            >
              원본 보기
            </a>
          </div>
        </div>
        <div className="mt-4 grid gap-2 grid-cols-2 lg:grid-cols-4">
          <InlineSpec label="카메라" value={specs.camera} />
          <InlineSpec label="렌즈" value={specs.lens} />
          <InlineSpec label="환산화각" value={specs.focal} />
          <InlineSpec label="해상도" value={photo.resolutionLabel} />
        </div>
      </div>

      <div className="grid gap-3">
        <div className="flex flex-wrap gap-3">
          <div className="w-full sm:w-52">
            <Select
              value={photo.reviewStatus}
              onValueChange={(value) => onReviewStatusChange(value as ReviewStatus)}
            >
              <SelectTrigger>
                <SelectValue placeholder="검수 상태" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">대기</SelectItem>
                <SelectItem value="approved">승인</SelectItem>
                <SelectItem value="rejected">반려</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {!galleryMode ? <>
          <label className="flex w-full items-center gap-3 rounded-[18px] border border-white/8 px-4 py-3 text-sm text-white/74 sm:w-52">
            <Checkbox
              checked={photo.cropFree}
              onCheckedChange={(checked) => onCropFreeChange(checked === true)}
            />
            크롭 없음
          </label>
          <label
            className={`flex w-full items-center gap-3 rounded-[18px] border border-white/8 px-4 py-3 text-sm sm:w-52 ${quizCandidateLocked ? "text-white/38" : "text-white/74"
              }`}
          >
            <Checkbox
              checked={photo.quizCandidate}
              disabled={quizCandidateLocked}
              onCheckedChange={(checked) =>
                onQuizCandidateChange(checked === true)
              }
            />
            퀴즈 후보
          </label>
          </> : null}
        </div>
      </div>
    </>
  );
}

function buildPhotoSpecs(photo: AdminDashboardView["photos"][number]) {
  return {
    camera: photo.cameraModelLabel || "정보 없음",
    lens: photo.lensLabel || "정보 없음",
    focal: normalizeAdminFocalLabel(photo.focalLabel),
  };
}

function InlineSpec({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-full border border-white/8 bg-white/4 px-3.5 py-2 text-sm text-white/78">
      <span className="mr-2 text-[11px] uppercase tracking-widest text-white/42">
        {label}
      </span>
      <span>{value}</span>
    </div>
  );
}
