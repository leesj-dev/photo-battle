import "server-only";

import { createHash, randomUUID } from "node:crypto";

import { and, asc, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { cache } from "react";
import {
  DEFAULT_NOTICES,
  DEFAULT_PHASE,
  EVENT_SUBTITLE,
  EVENT_TITLE,
  MOCK_OUTING_SCHEDULE,
  PHASE_LABELS,
  SETTINGS_ROW_ID,
} from "@/lib/constants";
import { getDb } from "@/lib/db/client";
import {
  eventSettings,
  outings,
  people,
  photoVotes,
  photos,
  publishedResults,
  quizAnswers,
  quizQuestions,
  submissionBatches,
  voteSessions,
} from "@/lib/db/schema";
import { getOptionalServerEnv, hasRuntimeBackend, missingBackendKeys } from "@/lib/env.server";
import { extractPhotoMetadata } from "@/lib/exif";
import { DEFAULT_IMAGE_VARIANT_SIZE, type ImageVariantSize } from "@/lib/image-variants";
import { createOpaqueToken, hashToken, normalizeIdentity } from "@/lib/identity";
import { selectPastOutings } from "@/lib/past-outings";
import {
  deletePhotoVariants,
  ensurePhotoVariants,
  loadPhotoVariant,
  photoVariantKey,
  savePhotoVariants,
} from "@/lib/photo-variants";
import {
  aovErrorForGuess,
  buildAwards,
  diagonalAovFromFocalMm,
  roundedQuizAnswerMm,
  sortQuizRanking,
  sortVoteRanking,
} from "@/lib/quiz";
import {
  createSignedReadUrl,
  createSignedUploadUrl,
  deleteObjects,
  downloadObject,
  getObjectSize,
} from "@/lib/r2";
import type {
  AdminDashboardView,
  EventPhase,
  LandingView,
  OutingLinks,
  OutingSchedule,
  OutingMode,
  OutingSummary,
  PastOutingView,
  PublishedResultsPayload,
  PublicPhoto,
  GalleryPhoto,
  ResultPhoto,
  ResultsParticipant,
  ResultsView,
  SubmissionLookup,
  VoteView,
} from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

type OutingRow = typeof outings.$inferSelect;

const EXIF_CAPTURED_AT_KEYS = [
  "DateTimeOriginal",
  "CreateDate",
  "DateTimeDigitized",
  "ModifyDate",
  "DateTime",
] as const;

function coerceExifNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
}

function coerceExifString(value: unknown) {
  if (typeof value !== "string") {
    return "";
  }

  return value.trim();
}

// publicPath가 있으면 공개된 사진이다. 예전 사진에는 공개 버킷의 JPEG 경로가 들어 있다.
function buildPublicPath(publicToken: string) {
  return photoVariantKey(publicToken, DEFAULT_IMAGE_VARIANT_SIZE);
}

function toResultsParticipant(person: {
  id: string;
  studentId: string;
  name: string;
}): ResultsParticipant {
  return {
    personId: person.id,
    studentId: person.studentId,
    name: person.name,
  };
}

function getStudentYearSortKey(studentId: string) {
  const match = studentId.match(/^(\d{4})/);
  return match ? match[1] : "9999";
}

function compareResultsPeopleOrder(
  left: Pick<ResultsParticipant, "studentId" | "name">,
  right: Pick<ResultsParticipant, "studentId" | "name">,
) {
  return (
    getStudentYearSortKey(left.studentId).localeCompare(
      getStudentYearSortKey(right.studentId),
      "ko-KR",
      { numeric: true },
    ) ||
    left.name.localeCompare(right.name, "ko-KR") ||
    left.studentId.localeCompare(right.studentId, "ko-KR", { numeric: true })
  );
}

function uniqueResultsParticipants(
  participants: ResultsParticipant[],
): ResultsParticipant[] {
  const map = new Map<string, ResultsParticipant>();

  for (const participant of participants) {
    if (!map.has(participant.personId)) {
      map.set(participant.personId, participant);
    }
  }

  return [...map.values()].sort(compareResultsPeopleOrder);
}

function normalizeImageDimensions(
  width: number | null,
  height: number | null,
  orientation: number | undefined,
) {
  if (!width || !height) {
    return { width: null, height: null };
  }

  const shouldSwap = orientation !== undefined && orientation >= 5 && orientation <= 8;
  return shouldSwap ? { width: height, height: width } : { width, height };
}

function formatMegapixelLabel(width: number | null, height: number | null) {
  if (!width || !height) {
    return null;
  }

  return `${((width * height) / 1_000_000).toFixed(1)}MP`;
}

function formatResolutionLabel(width: number | null, height: number | null) {
  if (!width || !height) {
    return "정보 없음";
  }

  const megapixelLabel = formatMegapixelLabel(width, height);
  return megapixelLabel
    ? `${width}x${height} (${megapixelLabel})`
    : `${width}x${height}`;
}

function formatFileSizeLabel(bytes: number | null | undefined) {
  if (typeof bytes !== "number" || !Number.isFinite(bytes) || bytes <= 0) {
    return "정보 없음";
  }

  if (bytes < 1024) {
    return `${bytes}B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)}KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)}MB`;
}

function parseExifDate(value: unknown) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  if (typeof value !== "string") {
    return null;
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  const normalized = /^\d{4}:\d{2}:\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? trimmed.replace(/^(\d{4}):(\d{2}):(\d{2})\s+/, "$1-$2-$3T")
    : trimmed;
  const date = new Date(normalized);

  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function extractCapturedAt(exif: Record<string, unknown>) {
  for (const key of EXIF_CAPTURED_AT_KEYS) {
    const parsed = parseExifDate(exif[key]);
    if (parsed) {
      return parsed;
    }
  }

  return null;
}

function buildCameraModelLabel(make: string, model: string) {
  if (make && model) {
    return model.toUpperCase().startsWith(make.toUpperCase())
      ? model
      : `${make} ${model}`;
  }

  return make || model || "";
}

function splitCameraLabelParts(cameraLabel: string) {
  return cameraLabel
    .split(/\s+\/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function looksLikeLensLabel(value: string) {
  return (
    /\b\d+(?:\.\d+)?(?:-\d+(?:\.\d+)?)?mm\b/i.test(value) ||
    /\bf\/\d/i.test(value) ||
    /\b(?:stm|usm|is|vr|oss|macro|tamron|sigma|summicron|summilux)\b/i.test(value)
  );
}

function splitFallbackCameraLabel(fallbackCameraLabel: string) {
  const parts = splitCameraLabelParts(fallbackCameraLabel);

  if (parts.length === 0) {
    return {
      cameraModelLabel: "정보 없음",
      lensLabel: "정보 없음",
    };
  }

  if (parts.length === 1) {
    return {
      cameraModelLabel: parts[0],
      lensLabel: "정보 없음",
    };
  }

  if (parts.length === 2) {
    const [first, second] = parts;
    if (looksLikeLensLabel(second)) {
      return {
        cameraModelLabel: coerceDisplayLabel(first),
        lensLabel: coerceDisplayLabel(second),
      };
    }

    return {
      cameraModelLabel: coerceDisplayLabel(buildCameraModelLabel(first, second)),
      lensLabel: "정보 없음",
    };
  }

  return {
    cameraModelLabel: coerceDisplayLabel(buildCameraModelLabel(parts[0] ?? "", parts[1] ?? "")),
    lensLabel: coerceDisplayLabel(parts.slice(2).join(" / ")),
  };
}

function coerceDisplayLabel(value: string | null | undefined) {
  const normalized = value?.trim();
  return normalized ? normalized : "정보 없음";
}

function extractCameraModelLabel(
  exif: Record<string, unknown>,
  fallbackCameraLabel: string,
) {
  const make = coerceExifString(exif.Make);
  const model = coerceExifString(exif.Model);
  const resolved = buildCameraModelLabel(make, model);
  if (resolved) {
    return coerceDisplayLabel(resolved);
  }

  return splitFallbackCameraLabel(fallbackCameraLabel).cameraModelLabel;
}

function formatNumericLabel(value: number) {
  return String(Number(value.toFixed(2)));
}

function formatLensInfo(value: unknown) {
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }

  if (!Array.isArray(value)) {
    return null;
  }

  const [minFocalRaw, maxFocalRaw, minApertureRaw, maxApertureRaw] = value;
  const minFocal = coerceExifNumber(minFocalRaw);
  const maxFocal = coerceExifNumber(maxFocalRaw);
  const minAperture = coerceExifNumber(minApertureRaw);
  const maxAperture = coerceExifNumber(maxApertureRaw);

  const focalLabel = minFocal
    ? maxFocal && maxFocal !== minFocal
      ? `${formatNumericLabel(minFocal)}-${formatNumericLabel(maxFocal)}mm`
      : `${formatNumericLabel(minFocal)}mm`
    : null;
  const apertureLabel = minAperture
    ? maxAperture && maxAperture !== minAperture
      ? `f/${formatNumericLabel(minAperture)}-${formatNumericLabel(maxAperture)}`
      : `f/${formatNumericLabel(minAperture)}`
    : null;

  if (!focalLabel) {
    return null;
  }

  return [focalLabel, apertureLabel].filter(Boolean).join(" ");
}

function extractLensDisplayValue(exif: Record<string, unknown>) {
  const directLensLabel = [
    exif.LensModel,
    exif.LensType,
    exif.LensID,
    exif.LensSpec,
    exif.Lens,
  ]
    .map((value) => coerceExifString(value))
    .find(Boolean);

  if (directLensLabel) {
    return directLensLabel;
  }

  return formatLensInfo(exif.LensInfo);
}

function extractLensLabel(
  exif: Record<string, unknown>,
  fallbackCameraLabel: string,
) {
  const lensLabel = extractLensDisplayValue(exif);
  if (lensLabel) {
    return coerceDisplayLabel(lensLabel);
  }

  return splitFallbackCameraLabel(fallbackCameraLabel).lensLabel;
}

function extractAdminPhotoMetadata(
  exif: Record<string, unknown>,
  fallbackCameraLabel: string,
) {
  let width =
    coerceExifNumber(exif.PixelXDimension) ??
    coerceExifNumber(exif.ExifImageWidth) ??
    coerceExifNumber(exif.ImageWidth);
  let height =
    coerceExifNumber(exif.PixelYDimension) ??
    coerceExifNumber(exif.ExifImageHeight) ??
    coerceExifNumber(exif.ImageHeight);
  const exifOrientation = coerceExifNumber(exif.Orientation) ?? undefined;
  const normalized = normalizeImageDimensions(width, height, exifOrientation ?? undefined);
  width = normalized.width;
  height = normalized.height;

  return {
    cameraModelLabel: extractCameraModelLabel(exif, fallbackCameraLabel),
    lensLabel: extractLensLabel(exif, fallbackCameraLabel),
    resolutionLabel: formatResolutionLabel(width, height),
    fileSizeLabel: "정보 없음",
    capturedAt: extractCapturedAt(exif),
  };
}

function shouldReloadAdminPhotoMetadata(
  metadata: ReturnType<typeof extractAdminPhotoMetadata>,
) {
  return (
    metadata.cameraModelLabel === "정보 없음" ||
    metadata.lensLabel === "정보 없음" ||
    metadata.resolutionLabel === "정보 없음" ||
    metadata.capturedAt === null
  );
}

async function resolveAdminPhotoMetadata(input: {
  exif: Record<string, unknown>;
  fallbackCameraLabel: string;
  focalLength: number | null;
  focalLength35: number | null;
  originalPath: string;
  originalFilename: string;
  uploadBucket: string;
}) {
  const initial = extractAdminPhotoMetadata(input.exif, input.fallbackCameraLabel);
  const initialFocalLength35 = input.focalLength35 ?? input.focalLength;

  if (!shouldReloadAdminPhotoMetadata(initial)) {
    return {
      ...initial,
      cameraLabel: input.fallbackCameraLabel || "메타데이터 없음",
      focalLength35: initialFocalLength35,
    };
  }

  try {
    const { buffer } = await downloadObject(input.uploadBucket, input.originalPath);
    const extracted = await extractPhotoMetadata(buffer, input.originalFilename);
    const resolved = extractAdminPhotoMetadata(
      extracted.exif,
      extracted.cameraLabel || input.fallbackCameraLabel,
    );

    return {
      ...resolved,
      cameraLabel:
        extracted.cameraLabel || input.fallbackCameraLabel || "메타데이터 없음",
      focalLength35: extracted.focalLength35 ?? extracted.focalLength ?? initialFocalLength35,
    };
  } catch {
    return {
      ...initial,
      cameraLabel: input.fallbackCameraLabel || "메타데이터 없음",
      focalLength35: initialFocalLength35,
    };
  }
}

const PHASE_WINDOWS: Array<{
  phase: EventPhase;
  startKey: keyof OutingSchedule;
}> = [
  {
    phase: "submission",
    startKey: "submissionStartAt",
  },
  {
    phase: "review",
    startKey: "reviewStartAt",
  },
  {
    phase: "voting",
    startKey: "votingStartAt",
  },
  {
    phase: "results",
    startKey: "resultsStartAt",
  },
];

function buildPlaceholderImage(label: string, accent: string) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" role="img" aria-label="${label}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#050505" />
          <stop offset="55%" stop-color="${accent}" />
          <stop offset="100%" stop-color="#141414" />
        </linearGradient>
      </defs>
      <rect width="1600" height="1000" fill="url(#bg)" />
      <circle cx="1180" cy="250" r="320" fill="rgba(255,255,255,0.14)" />
      <rect x="180" y="140" width="760" height="720" rx="28" fill="rgba(255,255,255,0.08)" />
      <path d="M280 760 L520 420 L720 610 L940 300 L1180 760 Z" fill="rgba(255,255,255,0.12)" />
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

const mockPhotos: PublicPhoto[] = [
  {
    id: "mock-1",
    publicToken: "mock-1",
    imageSrc: buildPlaceholderImage("Photo 01", "#684f39"),
    title: "Anonymous 01",
    statement: "검은 무대 위에 첫 장면만 남긴 full-bleed 프레임",
    accent: "#d6a46b",
    focalLabel: "35mm eq",
  },
  {
    id: "mock-2",
    publicToken: "mock-2",
    imageSrc: buildPlaceholderImage("Photo 02", "#3c5168"),
    title: "Anonymous 02",
    statement: "낮은 채도와 긴 그림자로 리듬을 만드는 도시 장면",
    accent: "#8ec5ff",
    focalLabel: "24mm eq",
  },
  {
    id: "mock-3",
    publicToken: "mock-3",
    imageSrc: buildPlaceholderImage("Photo 03", "#55503f"),
    title: "Anonymous 03",
    statement: "광각의 압축감보다 거리감이 먼저 읽히는 구성",
    accent: "#ead8a5",
    focalLabel: "85mm eq",
  },
];

const mockOuting: OutingSummary = {
  mode: "competition",
  id: "mock-outing",
  slug: "sample-outing",
  title: "샘플 출사",
  description: "반복 운영 가능한 출사 항목 예시",
  submissionStartAt: MOCK_OUTING_SCHEDULE.submissionStartAt,
  reviewStartAt: MOCK_OUTING_SCHEDULE.reviewStartAt,
  votingStartAt: MOCK_OUTING_SCHEDULE.votingStartAt,
  resultsStartAt: MOCK_OUTING_SCHEDULE.resultsStartAt,
  resolvedPhase: DEFAULT_PHASE,
  isLive: false,
};

function toIso(value: Date | string | null | undefined) {
  if (!value) {
    return null;
  }
  return (typeof value === "string" ? new Date(value) : value).toISOString();
}

function slugify(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function parseMaybeDate(value: string | null | undefined) {
  return value ? new Date(value) : null;
}

function deriveLegacyPhaseEnds(schedule: OutingSchedule) {
  return {
    submissionEndAt: parseMaybeDate(schedule.reviewStartAt),
    reviewEndAt: parseMaybeDate(schedule.votingStartAt),
    votingEndAt: parseMaybeDate(schedule.resultsStartAt),
    resultsEndAt: null,
  };
}

function outingWindow(row: OutingRow, phase: EventPhase) {
  if (row.mode === "gallery" && phase === "submission") {
    return { start: row.submissionStartAt, end: row.submissionEndAt };
  }
  const phaseIndex = PHASE_WINDOWS.findIndex((entry) => entry.phase === phase);
  const config = PHASE_WINDOWS[phaseIndex]!;
  const nextConfig = PHASE_WINDOWS[phaseIndex + 1];
  return {
    start: row[config.startKey] as Date | null,
    end: nextConfig ? (row[nextConfig.startKey] as Date | null) : null,
  };
}

function resolveOutingPhase(row: OutingRow, now = new Date()): EventPhase {
  if (row.mode === "gallery") return "submission";
  for (const config of PHASE_WINDOWS) {
    const start = row[config.startKey] as Date | null;
    const { end } = outingWindow(row, config.phase);

    if (start && now < start) {
      return config.phase;
    }

    if ((!start || now >= start) && (!end || now < end)) {
      return config.phase;
    }
  }

  return "results";
}

function isPhaseOpen(row: OutingRow, phase: EventPhase, now = new Date()) {
  if (row.mode === "gallery" && (phase !== "submission" || !row.submissionStartAt)) return false;
  const { start, end } = outingWindow(row, phase);

  if (start && now < start) {
    return false;
  }

  if (end && now >= end) {
    return false;
  }

  return true;
}

function isOutingLive(row: OutingRow, now = new Date()) {
  const start = row.submissionStartAt;

  if (start && now < start) {
    return false;
  }

  return true;
}

function toOutingSummary(row: OutingRow, now = new Date()): OutingSummary {
  return {
    id: row.id,
    mode: row.mode,
    submissionEndAt: toIso(row.submissionEndAt),
    slug: row.slug,
    title: row.title,
    description: row.description,
    submissionStartAt: toIso(row.submissionStartAt),
    reviewStartAt: toIso(row.reviewStartAt),
    votingStartAt: toIso(row.votingStartAt),
    resultsStartAt: toIso(row.resultsStartAt),
    resolvedPhase: resolveOutingPhase(row, now),
    isLive: isOutingLive(row, now),
  };
}

function formatPhaseDeadline(row: OutingRow | null) {
  if (!row) {
    return "활성 출사를 지정하면 일정이 자동 반영됩니다.";
  }

  const now = new Date();
  const phase = resolveOutingPhase(row, now);
  const labels: Record<EventPhase, string> = {
    submission: "제출 마감",
    review: "검수 종료",
    voting: "투표 마감",
    results: "결과 발표",
  };
  const { start, end } = outingWindow(row, phase);

  if (start && now < start) {
    return `${labels[phase]} 시작 · ${formatDateTime(start)}`;
  }

  if (end) {
    return `${labels[phase]} · ${formatDateTime(end)}`;
  }

  if (start) {
    return `${labels[phase]} 시작 · ${formatDateTime(start)}`;
  }

  return "일정 미설정";
}

function defaultIssues() {
  const missing = missingBackendKeys();
  return missing.length
    ? [`백엔드 연결 전입니다. 다음 환경 변수가 필요합니다: ${missing.join(", ")}`]
    : [];
}

function mockLanding(issues = defaultIssues()): LandingView {
  return {
    configured: false,
    currentPhase: DEFAULT_PHASE,
    title: EVENT_TITLE,
    subtitle: EVENT_SUBTITLE,
    outing: mockOuting,
    phaseLabel: PHASE_LABELS[DEFAULT_PHASE],
    deadlineLabel: "환경 변수와 DB 연결 후 출사 일정을 설정하세요.",
    notices: DEFAULT_NOTICES,
    metrics: [
      { label: "제출 가능 수", value: "최대 5장" },
      { label: "투표 선택", value: "3장" },
      { label: "화각 퀴즈", value: "3문항" },
    ],
    previewPhotos: mockPhotos,
    issues,
  };
}

function mockVote(issues = defaultIssues()): VoteView {
  return {
    configured: false,
    currentPhase: "voting",
    isOpen: false,
    outing: mockOuting,
    phaseLabel: PHASE_LABELS.voting,
    photos: mockPhotos,
    quizQuestions: [
      {
        id: "mock-q1",
        photoId: "mock-1",
        order: 1,
        prompt: "사진 1",
        answerMm: 35,
        answerAov: diagonalAovFromFocalMm(35),
      },
      {
        id: "mock-q2",
        photoId: "mock-2",
        order: 2,
        prompt: "사진 2",
        answerMm: 24,
        answerAov: diagonalAovFromFocalMm(24),
      },
      {
        id: "mock-q3",
        photoId: "mock-3",
        order: 3,
        prompt: "사진 3",
        answerMm: 85,
        answerAov: diagonalAovFromFocalMm(85),
      },
    ],
    issues,
  };
}

function mockResults(issues = defaultIssues()): ResultsView {
  const mockQuizQuestions = mockVote().quizQuestions.map((question) => ({
    id: question.id,
    order: question.order,
    photoId: question.photoId,
    answerMm: question.answerMm,
  }));
  const mockParticipants = Array.from({ length: 12 }, (_, index) => ({
    personId: `mock-person-${index + 1}`,
    studentId: `2024${String(index + 1).padStart(4, "0")}`,
    name: `예시 참가자 ${index + 1}`,
  }));

  return {
    configured: false,
    published: false,
    currentPhase: "results",
    outing: mockOuting,
    phaseLabel: PHASE_LABELS.results,
    summary: {
      totalVoters: 12,
      totalPhotoSubmitters: 8,
    },
    voters: mockParticipants,
    photoSubmitters: mockParticipants.slice(0, 8),
    photos: mockPhotos.map((photo, index) => ({
      ...photo,
      photographerName: `예시 참가자 ${index + 1}`,
      photographerStudentId: `2024${String(index + 1).padStart(4, "0")}`,
    })),
    quizPhotos: mockPhotos.map((photo, index) => ({
      ...photo,
      photographerName: `예시 참가자 ${index + 1}`,
      photographerStudentId: `2024${String(index + 1).padStart(4, "0")}`,
    })),
    quizQuestions: mockQuizQuestions,
    quizRanking: [
      {
        personId: "mock-person-1",
        studentId: "20240002",
        name: "예시 퀴즈러",
        totalError: 1.12,
        exactMatches: 1,
        submittedAt: new Date().toISOString(),
        answers: mockQuizQuestions.map((question, index) => ({
          questionId: question.id,
          guessedMm: [35, 24, 85][index] ?? null,
          errorDegrees: [0, 0.42, 0.7][index] ?? null,
        })),
      },
      {
        personId: "mock-person-2",
        studentId: "20240003",
        name: "예시 참가자 3",
        totalError: 3.45,
        exactMatches: 0,
        submittedAt: new Date().toISOString(),
        answers: mockQuizQuestions.map((question, index) => ({
          questionId: question.id,
          guessedMm: [28, 35, 70][index] ?? null,
          errorDegrees: [1.1, 1.2, 1.15][index] ?? null,
        })),
      },
    ],
    awards: [
      {
        slot: "vote-1",
        category: "vote",
        title: "투표 1위",
        winnerName: "예시 참가자",
        winnerStudentId: "20240001",
        scoreLabel: "12표",
        photo: mockPhotos[0],
      },
      {
        slot: "quiz-1",
        category: "quiz",
        title: "퀴즈 1위",
        winnerName: "예시 퀴즈러",
        winnerStudentId: "20240002",
        scoreLabel: "평균 오차 0.37°",
      },
    ],
    issues,
  };
}

function mockAdmin(issues = defaultIssues()): AdminDashboardView {
  const now = new Date().toISOString();
  return {
    configured: false,
    authenticated: false,
    settings: {
      activeOutingId: mockOuting.id,
      notices: DEFAULT_NOTICES,
    },
    outings: [mockOuting],
    activeOuting: mockOuting,
    photos: mockPhotos.map((photo, index) => ({
      id: photo.id,
      studentId: `20240${index + 1}`,
      name: `예시 참가자 ${index + 1}`,
      originalFilename: `IMG_00${index + 1}.JPG`,
      mimeType: "image/jpeg",
      submittedAt: now,
      reviewStatus: index === 0 ? "approved" : "pending",
      cropFree: index !== 1,
      quizCandidate: index === 0,
      cameraLabel: "SONY / ILCE-7M4 / FE 20-70mm F4 G",
      cameraModelLabel: "SONY ILCE-7M4",
      lensLabel: "FE 20-70mm F4 G",
      focalLabel: photo.focalLabel,
      resolutionLabel: "6000x4000 (24.0MP)",
      fileSizeLabel: "8.40MB",
      capturedAt: now,
      previewSrc: photo.imageSrc,
      originalUrl: photo.imageSrc,
    })),
    quizQuestions: mockVote().quizQuestions,
    preparedResults: null,
    issues,
  };
}

async function ensureSettings() {
  const db = getDb();
  const now = new Date();
  const defaultOutingId = "default-outing";
  const [existingSettings] = await db
    .select()
    .from(eventSettings)
    .where(eq(eventSettings.id, SETTINGS_ROW_ID))
    .limit(1);
  let outingRows = await db.select().from(outings).orderBy(desc(outings.createdAt));

  if (!existingSettings && outingRows.length === 0) {
    await db
      .insert(outings)
      .values({
        id: defaultOutingId,
        slug: "default-outing",
        title: "기본 출사",
        description: "반복 운영을 위한 기본 출사 항목",
        submissionStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.submissionStartAt),
        reviewStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.reviewStartAt),
        votingStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.votingStartAt),
        resultsStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.resultsStartAt),
        ...deriveLegacyPhaseEnds(MOCK_OUTING_SCHEDULE),
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing();

    outingRows = await db.select().from(outings).orderBy(desc(outings.createdAt));
  }

  if (!existingSettings) {
    await db
      .insert(eventSettings)
      .values({
        id: SETTINGS_ROW_ID,
        title: EVENT_TITLE,
        subtitle: EVENT_SUBTITLE,
        activeOutingId: outingRows[0]?.id ?? null,
        notices: DEFAULT_NOTICES,
        updatedAt: now,
      })
      .onConflictDoNothing();
  }

  const [settings] = await db
    .select()
    .from(eventSettings)
    .where(eq(eventSettings.id, SETTINGS_ROW_ID))
    .limit(1);

  if (!settings) {
    throw new Error("Event settings row could not be loaded.");
  }

  const activeOuting =
    outingRows.find((row) => row.id === settings.activeOutingId) ?? outingRows[0] ?? null;
  const nextActiveOutingId = activeOuting?.id ?? null;

  if (settings.activeOutingId !== nextActiveOutingId) {
    await db
      .update(eventSettings)
      .set({
        activeOutingId: nextActiveOutingId,
        updatedAt: new Date(),
      })
      .where(eq(eventSettings.id, SETTINGS_ROW_ID));
  }

  return {
    settings: {
      ...settings,
      activeOutingId: nextActiveOutingId,
    },
    outings: outingRows,
    activeOuting,
  };
}

async function getOrCreatePerson(studentId: string, name: string) {
  const db = getDb();
  const identity = normalizeIdentity(studentId, name);

  await db
    .insert(people)
    .values({
      id: randomUUID(),
      studentId: identity.studentId,
      name: identity.name,
      normalizedKey: identity.key,
      createdAt: new Date(),
    })
    .onConflictDoNothing();

  const [person] = await db
    .select()
    .from(people)
    .where(eq(people.normalizedKey, identity.key))
    .limit(1);

  if (!person) {
    throw new Error("Participant could not be created.");
  }

  return person;
}

async function createStorageSignedUrl(path: string, bucket: string) {
  return createSignedReadUrl({
    bucket,
    key: path,
    expiresIn: 60 * 60,
  });
}

async function removeStorageObjects(bucket: string, paths: string[]) {
  await deleteObjects(bucket, paths);
}

async function buildPublicPhotosFromRows(
  rows: Array<{
    id: string;
    publicToken: string;
    publicPath: string | null;
    focalLength35: number | null;
  }>,
) {
  return rows.map((photo, index) => ({
    id: photo.id,
    publicToken: photo.publicToken,
    imageSrc: photo.publicPath
      ? `/api/media/${photo.publicToken}`
      : buildPlaceholderImage(`Photo ${index + 1}`, "#483c2f"),
    title: `Anonymous ${String(index + 1).padStart(2, "0")}`,
    statement: "메타데이터를 제거한 공개본으로만 노출됩니다.",
    accent: ["#d6a46b", "#8ec5ff", "#ead8a5", "#f09d75"][index % 4],
    focalLabel: photo.focalLength35
      ? `${roundedQuizAnswerMm(photo.focalLength35)}mm eq`
      : "화각 정보 준비 중",
  }));
}

function ballotOrderHash(outingId: string, photoId: string) {
  return createHash("sha256").update(`${outingId}:${photoId}`).digest("hex");
}

function sortRowsForBallot<T extends { id: string }>(rows: T[], outingId: string) {
  return [...rows].sort((left, right) => {
    const leftHash = ballotOrderHash(outingId, left.id);
    const rightHash = ballotOrderHash(outingId, right.id);
    return leftHash.localeCompare(rightHash) || left.id.localeCompare(right.id);
  });
}

async function buildResultPhotosFromRows(
  rows: Array<{
    photo: {
      id: string;
      createdAt: Date;
      publicToken: string;
      publicPath: string | null;
      focalLength35: number | null;
    };
    batch: {
      submittedAt: Date;
    };
    person: {
      name: string;
      studentId: string;
    };
  }>,
): Promise<ResultPhoto[]> {
  const publicPhotos = await buildPublicPhotosFromRows(
    rows.map(({ photo }) => ({
      id: photo.id,
      publicToken: photo.publicToken,
      publicPath: photo.publicPath,
      focalLength35: photo.focalLength35,
    })),
  );

  return publicPhotos.map((photo, index) => ({
    ...photo,
    photographerName: rows[index]?.person.name ?? "이름 없음",
    photographerStudentId: rows[index]?.person.studentId ?? "",
    title: rows[index]?.person.name
      ? `${rows[index].person.name}님의 사진`
      : photo.title,
  }));
}

function sortResultRowsForDisplay<
  T extends {
    photo: {
      id: string;
      createdAt: Date;
    };
    batch: {
      submittedAt: Date;
    };
    person: {
      studentId: string;
      name: string;
    };
  },
>(rows: T[]) {
  return [...rows].sort((left, right) => {
    const participantDiff = compareResultsPeopleOrder(left.person, right.person);
    if (participantDiff !== 0) {
      return participantDiff;
    }

    const submittedAtDiff =
      left.batch.submittedAt.getTime() - right.batch.submittedAt.getTime();
    if (submittedAtDiff !== 0) {
      return submittedAtDiff;
    }

    const createdAtDiff =
      left.photo.createdAt.getTime() - right.photo.createdAt.getTime();
    if (createdAtDiff !== 0) {
      return createdAtDiff;
    }

    return left.photo.id.localeCompare(right.photo.id);
  });
}

async function publishPhoto(photoId: string) {
  const db = getDb();
  const [row] = await db.select().from(photos).where(eq(photos.id, photoId)).limit(1);

  if (!row) {
    throw new Error("Photo not found.");
  }

  await ensurePhotoVariants(row);
  // 예전 JPEG 공개본의 경로는 출사를 삭제할 때 필요하므로 덮어쓰지 않는다.
  if (!row.publicPath) {
    await db.update(photos).set({ publicPath: buildPublicPath(row.publicToken) }).where(eq(photos.id, row.id));
  }
}

async function prepareResultsPayload(outingId: string) {
  const db = getDb();
  const approvedRows = await db
    .select({
      photo: photos,
      batch: submissionBatches,
      person: people,
    })
    .from(photos)
    .innerJoin(
      submissionBatches,
      eq(photos.submissionBatchId, submissionBatches.id),
    )
    .innerJoin(people, eq(submissionBatches.personId, people.id))
    .where(and(eq(photos.outingId, outingId), eq(photos.reviewStatus, "approved")));
  const questionRows = await db
    .select()
    .from(quizQuestions)
    .where(eq(quizQuestions.outingId, outingId))
    .orderBy(asc(quizQuestions.order));
  const questionPhotoIds = questionRows.map((question) => question.photoId);
  const quizQuestionRows =
    questionPhotoIds.length > 0
      ? await db
          .select({
            photo: photos,
            batch: submissionBatches,
            person: people,
          })
          .from(photos)
          .innerJoin(
            submissionBatches,
            eq(photos.submissionBatchId, submissionBatches.id),
          )
          .innerJoin(people, eq(submissionBatches.personId, people.id))
          .where(inArray(photos.id, questionPhotoIds))
      : [];
  const voteRows = await db
    .select({
      voteSessionId: photoVotes.voteSessionId,
      photoId: photoVotes.photoId,
    })
    .from(photoVotes)
    .innerJoin(voteSessions, eq(photoVotes.voteSessionId, voteSessions.id))
    .where(eq(voteSessions.outingId, outingId));

  const quizAnswerRows = await db
    .select()
    .from(quizAnswers)
    .innerJoin(voteSessions, eq(quizAnswers.voteSessionId, voteSessions.id))
    .where(eq(voteSessions.outingId, outingId));

  const voteSessionRows = await db
    .select({
      session: voteSessions,
      person: people,
    })
    .from(voteSessions)
    .innerJoin(people, eq(voteSessions.personId, people.id))
    .where(eq(voteSessions.outingId, outingId));
  const voters = uniqueResultsParticipants(
    voteSessionRows.map(({ person }) => toResultsParticipant(person)),
  );
  const photoSubmitters = uniqueResultsParticipants(
    // 투표와 순위는 발표한 대로 두되, 제출을 취소한 사람과 사진은 목록에서 뺀다.
    approvedRows
      .filter(({ batch }) => batch.status === "active")
      .map(({ person }) => toResultsParticipant(person)),
  );

  const voteCounts = new Map<string, number>();
  const voteSelectionsByPhoto = new Map<
    string,
    Array<{
      personId: string;
      studentId: string;
      name: string;
    }>
  >();
  const voteBallotsBySession = new Map<string, string[]>();
  const voteSessionIdentityMap = new Map(
    voteSessionRows.map(({ session, person }) => [
      session.id,
      {
        personId: person.id,
        studentId: person.studentId,
        name: person.name,
      },
    ]),
  );
  for (const row of voteRows) {
    voteCounts.set(row.photoId, (voteCounts.get(row.photoId) ?? 0) + 1);

    const selectedPhotoIds = voteBallotsBySession.get(row.voteSessionId) ?? [];
    selectedPhotoIds.push(row.photoId);
    voteBallotsBySession.set(row.voteSessionId, selectedPhotoIds);

    const voter = voteSessionIdentityMap.get(row.voteSessionId);
    if (!voter) {
      continue;
    }

    const selectedBy = voteSelectionsByPhoto.get(row.photoId) ?? [];
    selectedBy.push(voter);
    voteSelectionsByPhoto.set(row.photoId, selectedBy);
  }

  const voteBallots = voteSessionRows.map(({ session, person }) => ({
    personId: person.id,
    studentId: person.studentId,
    name: person.name,
    selectedPhotoIds: voteBallotsBySession.get(session.id) ?? [],
  }));

  const totalVotesByPersonId = new Map<string, number>();
  for (const { photo, person } of approvedRows) {
    totalVotesByPersonId.set(
      person.id,
      (totalVotesByPersonId.get(person.id) ?? 0) + (voteCounts.get(photo.id) ?? 0),
    );
  }

  const voteRanking = sortVoteRanking(
    approvedRows.map(({ photo, person }) => ({
      personId: person.id,
      studentId: person.studentId,
      name: person.name,
      votes: voteCounts.get(photo.id) ?? 0,
      totalVotesReceived: totalVotesByPersonId.get(person.id) ?? 0,
      photoId: photo.id,
      selectedBy: voteSelectionsByPhoto.get(photo.id) ?? [],
    })),
  );

  const approvedRowsByPhotoId = new Map(
    approvedRows.map((row) => [row.photo.id, row]),
  );
  const quizQuestionRowsByPhotoId = new Map(
    quizQuestionRows.map((row) => [row.photo.id, row]),
  );
  const extraQuizRows = questionRows
    .map((question) => quizQuestionRowsByPhotoId.get(question.photoId))
    .filter((row): row is (typeof quizQuestionRows)[number] => {
      if (!row) {
        return false;
      }

      return !approvedRowsByPhotoId.has(row.photo.id);
    });
  const resultPhotos = await buildResultPhotosFromRows(
    sortResultRowsForDisplay(approvedRows),
  );
  const quizPhotos = await buildResultPhotosFromRows(
    sortResultRowsForDisplay([...approvedRows, ...extraQuizRows]),
  );
  const cancelledPhotoIds = new Set(
    approvedRows
      .filter(({ batch }) => batch.status !== "active")
      .map(({ photo }) => photo.id),
  );
  const photoMap = new Map(resultPhotos.map((photo) => [photo.id, photo]));
  const quizQuestionsForResults = questionRows.map((question) => ({
    id: question.id,
    order: question.order,
    photoId: question.photoId,
    answerMm: question.answerMm,
  }));

  const quizAnswersBySession = new Map<
    string,
    Map<
      string,
      {
        guessedMm: number;
        errorDegrees: number;
        exactMatch: boolean;
      }
    >
  >();
  for (const row of quizAnswerRows) {
    const list = quizAnswersBySession.get(row.quiz_answers.voteSessionId) ?? new Map();
    list.set(row.quiz_answers.quizQuestionId, {
      guessedMm: row.quiz_answers.guessedMm,
      errorDegrees: row.quiz_answers.errorDegrees,
      exactMatch: row.quiz_answers.exactMatch,
    });
    quizAnswersBySession.set(row.quiz_answers.voteSessionId, list);
  }

  const quizRanking = sortQuizRanking(
    voteSessionRows.map(({ session, person }) => {
      const answers = quizAnswersBySession.get(session.id) ?? new Map();
      const orderedAnswers = quizQuestionsForResults.map((question) => {
        const answer = answers.get(question.id);
        return {
          questionId: question.id,
          guessedMm: answer?.guessedMm ?? null,
          errorDegrees: answer?.errorDegrees ?? null,
        };
      });
      return {
        personId: person.id,
        studentId: person.studentId,
        name: person.name,
        totalError: orderedAnswers.reduce(
          (sum, entry) => sum + (entry.errorDegrees ?? 0),
          0,
        ),
        exactMatches: [...answers.values()].filter((entry) => entry.exactMatch).length,
        submittedAt: session.submittedAt.toISOString(),
        answers: orderedAnswers,
      };
    }),
  );

  const basePayload = {
    generatedAt: new Date().toISOString(),
    summary: {
      totalVoters: voters.length,
      totalPhotoSubmitters: photoSubmitters.length,
    },
    voters,
    photoSubmitters,
    photos: resultPhotos.filter((photo) => !cancelledPhotoIds.has(photo.id)),
    quizPhotos,
    quizQuestions: quizQuestionsForResults,
    voteBallots,
    voteRanking,
    quizRanking,
  };

  return {
    ...basePayload,
    awards: buildAwards(basePayload, photoMap),
  } satisfies PublishedResultsPayload;
}

export async function getLandingView(): Promise<LandingView> {
  if (!hasRuntimeBackend()) {
    return mockLanding();
  }

  try {
    const db = getDb();
    const { settings, activeOuting } = await ensureSettings();
    if (!activeOuting) {
      return {
        ...mockLanding([]),
        configured: true,
        outing: null,
        issues: ["관리자 페이지에서 활성 출사를 먼저 지정해 주세요."],
      };
    }
    const outingSummary = toOutingSummary(activeOuting);

    const [submissionsCount] = await db
      .select({ value: sql<number>`count(*)` })
      .from(submissionBatches)
      .where(
        and(
          eq(submissionBatches.outingId, activeOuting.id),
          eq(submissionBatches.status, "active"),
        ),
      );
    const [approvedCount] = await db
      .select({ value: sql<number>`count(*)` })
      .from(photos)
      .where(and(eq(photos.outingId, activeOuting.id), eq(photos.reviewStatus, "approved")));
    const [voterCount] = await db
      .select({ value: sql<number>`count(*)` })
      .from(voteSessions)
      .where(eq(voteSessions.outingId, activeOuting.id));
    const previewRows = await db
      .select({
        id: photos.id,
        publicToken: photos.publicToken,
        publicPath: photos.publicPath,
        focalLength35: photos.focalLength35,
      })
      .from(photos)
      .where(and(eq(photos.outingId, activeOuting.id), eq(photos.reviewStatus, "approved")))
      .orderBy(desc(photos.createdAt))
      .limit(3);

    return {
      configured: true,
      currentPhase: outingSummary.resolvedPhase,
      title: settings.title,
      subtitle: settings.subtitle,
      outing: outingSummary,
      phaseLabel: PHASE_LABELS[outingSummary.resolvedPhase],
      deadlineLabel: formatPhaseDeadline(activeOuting),
      notices: settings.notices,
      metrics: [
        { label: "활성 제출", value: String(submissionsCount?.value ?? 0) },
        { label: "승인 사진", value: String(approvedCount?.value ?? 0) },
        { label: "참여 투표", value: String(voterCount?.value ?? 0) },
      ],
      previewPhotos:
        previewRows.length > 0 ? await buildPublicPhotosFromRows(previewRows) : mockPhotos,
      issues: [],
    };
  } catch (error) {
    return mockLanding([
      error instanceof Error ? error.message : "데이터를 불러오지 못했습니다.",
    ]);
  }
}

export async function getGalleryPhotos(): Promise<GalleryPhoto[]> {
  if (!hasRuntimeBackend()) return [];
  const { activeOuting } = await ensureSettings();
  if (!activeOuting || activeOuting.mode !== "gallery") return [];
  return loadGalleryPhotos(activeOuting.id);
}

async function loadGalleryPhotos(outingId: string): Promise<GalleryPhoto[]> {
  const rows = await getDb().select({
    id: photos.id, publicToken: photos.publicToken, publicPath: photos.publicPath,
    focalLength35: photos.focalLength35, name: people.name,
  }).from(photos)
    .innerJoin(submissionBatches, eq(photos.submissionBatchId, submissionBatches.id))
    .innerJoin(people, eq(submissionBatches.personId, people.id))
    .where(and(eq(photos.outingId, outingId), eq(submissionBatches.status, "active"), eq(photos.reviewStatus, "approved")))
    .orderBy(desc(photos.createdAt), asc(photos.id));
  const visibleRows = rows.filter((row) => row.publicPath);
  return (await buildPublicPhotosFromRows(visibleRows)).map((photo, index) => ({ ...photo, title: `${visibleRows[index].name}의 출사 사진`, photographerName: visibleRows[index].name }));
}

export async function getVoteView(): Promise<VoteView> {
  if (!hasRuntimeBackend()) {
    return mockVote();
  }

  try {
    const db = getDb();
    const { activeOuting } = await ensureSettings();

    if (!activeOuting) {
      return {
        ...mockVote([]),
        configured: true,
        outing: null,
        issues: ["활성 출사가 없습니다."],
      };
    }

    const outingSummary = toOutingSummary(activeOuting);
    const photoRows = await db
      .select({
        id: photos.id,
        publicToken: photos.publicToken,
        publicPath: photos.publicPath,
        focalLength35: photos.focalLength35,
      })
      .from(photos)
      .where(
        and(
          eq(photos.outingId, activeOuting.id),
          or(eq(photos.reviewStatus, "approved"), eq(photos.quizCandidate, true)),
        ),
      )
      .orderBy(asc(photos.createdAt));

    const questionRows = await db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.outingId, activeOuting.id))
      .orderBy(asc(quizQuestions.order));

    return {
      configured: true,
      currentPhase: outingSummary.resolvedPhase,
      isOpen: isPhaseOpen(activeOuting, "voting"),
      outing: outingSummary,
      phaseLabel: PHASE_LABELS[outingSummary.resolvedPhase],
      photos:
        photoRows.length > 0 ? await buildPublicPhotosFromRows(photoRows) : mockPhotos,
      quizQuestions: questionRows.map((question) => ({
        id: question.id,
        photoId: question.photoId,
        order: question.order,
        prompt: `Q${question.order}`,
        answerMm: question.answerMm,
        answerAov: question.answerAov,
      })),
      issues: [],
    };
  } catch (error) {
    return mockVote([
      error instanceof Error ? error.message : "투표 데이터를 불러오지 못했습니다.",
    ]);
  }
}

export async function getVoteBallot(input: {
  studentId: string;
  name: string;
}) {
  if (!hasRuntimeBackend()) {
    return {
      photos: mockPhotos,
    };
  }

  const db = getDb();
  const { activeOuting } = await ensureSettings();

  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  if (activeOuting.mode === "gallery") throw new Error("갤러리형 출사에서는 투표를 진행하지 않습니다.");

  const identity = normalizeIdentity(input.studentId, input.name);
  const [person] = await db
    .select()
    .from(people)
    .where(eq(people.normalizedKey, identity.key))
    .limit(1);

  if (person) {
    const [existingVote] = await db
      .select({ id: voteSessions.id })
      .from(voteSessions)
      .where(
        and(
          eq(voteSessions.outingId, activeOuting.id),
          eq(voteSessions.personId, person.id),
        ),
      )
      .limit(1);

    if (existingVote) {
      throw new Error("이미 투표와 퀴즈를 제출했습니다.");
    }
  }

  const photoRows = await db
    .select({
      id: photos.id,
      publicToken: photos.publicToken,
      publicPath: photos.publicPath,
      focalLength35: photos.focalLength35,
      ownerPersonId: submissionBatches.personId,
    })
    .from(photos)
    .innerJoin(
      submissionBatches,
      eq(photos.submissionBatchId, submissionBatches.id),
    )
    .where(and(eq(photos.outingId, activeOuting.id), eq(photos.reviewStatus, "approved")))
    .orderBy(asc(photos.createdAt));

  const eligibleRows = person
    ? photoRows.filter((photo) => photo.ownerPersonId !== person.id)
    : photoRows;
  const orderedRows = sortRowsForBallot(eligibleRows, activeOuting.id);

  return {
    photos: orderedRows.length > 0 ? await buildPublicPhotosFromRows(orderedRows) : [],
  };
}

export async function getResultsView(): Promise<ResultsView> {
  if (!hasRuntimeBackend()) {
    return mockResults();
  }

  try {
    const { activeOuting } = await ensureSettings();

    if (!activeOuting) {
      return {
        ...mockResults([]),
        configured: true,
        outing: null,
        issues: ["활성 출사가 없습니다."],
      };
    }

    return await loadResultsView(activeOuting);
  } catch (error) {
    return mockResults([
      error instanceof Error ? error.message : "결과를 불러오지 못했습니다.",
    ]);
  }
}

async function loadResultsView(outing: OutingRow): Promise<ResultsView> {
  const db = getDb();
  const outingSummary = toOutingSummary(outing);
  const [published] = await db
    .select()
    .from(publishedResults)
    .where(eq(publishedResults.outingId, outing.id))
    .orderBy(desc(publishedResults.publishedAt))
    .limit(1);
  const shouldShowPublished =
    Boolean(published) && outingSummary.resolvedPhase === "results";
  const payload = shouldShowPublished
    ? await prepareResultsPayload(outing.id)
    : null;

  return {
    configured: true,
    published: shouldShowPublished,
    currentPhase: outingSummary.resolvedPhase,
    outing: outingSummary,
    phaseLabel: PHASE_LABELS[outingSummary.resolvedPhase],
    summary: payload?.summary ?? mockResults([]).summary,
    voters: payload?.voters ?? [],
    photoSubmitters: payload?.photoSubmitters ?? [],
    photos: payload?.photos ?? [],
    quizPhotos: payload?.quizPhotos ?? [],
    quizQuestions: payload?.quizQuestions ?? [],
    quizRanking: payload?.quizRanking ?? [],
    awards: payload?.awards ?? [],
    issues: [],
  };
}

/** 활성 출사가 아니면서 학생에게 이미 공개된 출사만 고른다. 발표하지 않은 경연형은 제외한다. */
const loadPastOutings = cache(async () => {
  const { activeOuting, outings: outingRows } = await ensureSettings();
  const db = getDb();
  const [photoRows, publishedRows] = await Promise.all([
    db
      .selectDistinct({ outingId: photos.outingId })
      .from(photos)
      .innerJoin(submissionBatches, eq(photos.submissionBatchId, submissionBatches.id))
      .where(
        and(
          eq(photos.reviewStatus, "approved"),
          eq(submissionBatches.status, "active"),
          isNotNull(photos.publicPath),
        ),
      ),
    db.selectDistinct({ outingId: publishedResults.outingId }).from(publishedResults),
  ]);

  return {
    activeOuting,
    past: selectPastOutings(
      outingRows.map((row) => ({ row, ...toOutingSummary(row) })),
      activeOuting?.id ?? null,
      new Set(photoRows.map((row) => row.outingId)),
      new Set(publishedRows.map((row) => row.outingId)),
    ),
  };
});

export async function getOutingLinks(): Promise<OutingLinks> {
  if (!hasRuntimeBackend()) return { active: null, past: [] };

  try {
    const { activeOuting, past } = await loadPastOutings();
    return {
      active: activeOuting ? { slug: activeOuting.slug, title: activeOuting.title } : null,
      past: past.map(({ slug, title }) => ({ slug, title })),
    };
  } catch (error) {
    // 지난 출사 목록을 읽지 못해도 현재 출사 화면은 보여준다.
    console.error("지난 출사 목록을 불러오지 못했습니다.", error);
    return { active: null, past: [] };
  }
}

export async function getPastOutingView(slug: string): Promise<PastOutingView | null> {
  if (!hasRuntimeBackend()) return null;

  const { activeOuting, past } = await loadPastOutings();
  if (activeOuting?.slug === slug) return { kind: "active" };

  const outing = past.find((entry) => entry.slug === slug);
  if (!outing) return null;

  return outing.mode === "gallery"
    ? { kind: "gallery", title: outing.title, photos: await loadGalleryPhotos(outing.id) }
    : { kind: "results", title: outing.title, results: await loadResultsView(outing.row) };
}

export async function getAdminDashboardView(
  authenticated: boolean,
): Promise<AdminDashboardView> {
  if (!hasRuntimeBackend()) {
    return mockAdmin();
  }

  try {
    const db = getDb();
    const env = getOptionalServerEnv();
    const { settings, activeOuting, outings: outingRows } = await ensureSettings();
    const outingSummaries = outingRows.map((row) => toOutingSummary(row));

    if (!authenticated) {
      return {
        ...mockAdmin([]),
        configured: true,
        authenticated: false,
        settings: {
          activeOutingId: settings.activeOutingId,
          notices: settings.notices,
        },
        outings: outingSummaries,
        activeOuting: activeOuting ? toOutingSummary(activeOuting) : null,
        issues: [],
      };
    }

    if (!activeOuting) {
      return {
        configured: true,
        authenticated: true,
        settings: {
          activeOutingId: null,
          notices: settings.notices,
        },
        outings: outingSummaries,
        activeOuting: null,
        photos: [],
        quizQuestions: [],
        preparedResults: null,
        issues: ["출사를 하나 만들고 활성 출사로 지정해 주세요."],
      };
    }

    const rows = await db
      .select({
        photo: photos,
        batch: submissionBatches,
        person: people,
      })
      .from(photos)
      .innerJoin(
        submissionBatches,
        eq(photos.submissionBatchId, submissionBatches.id),
      )
      .innerJoin(people, eq(submissionBatches.personId, people.id))
      .where(eq(photos.outingId, activeOuting.id))
      .orderBy(desc(photos.createdAt));

    const quizRows = await db
      .select()
      .from(quizQuestions)
      .where(eq(quizQuestions.outingId, activeOuting.id))
      .orderBy(asc(quizQuestions.order));

    const adminPhotos = await Promise.all(
      rows.map(async (row) => {
        const [originalUrl, originalSizeBytes, metadata] = await Promise.all([
          createStorageSignedUrl(row.photo.originalPath, env.uploadBucket),
          getObjectSize(env.uploadBucket, row.photo.originalPath).catch(() => null),
          resolveAdminPhotoMetadata({
            exif: row.photo.exif,
            fallbackCameraLabel: row.photo.cameraLabel,
            focalLength: row.photo.focalLength,
            focalLength35: row.photo.focalLength35,
            originalPath: row.photo.originalPath,
            originalFilename: row.photo.originalFilename,
            uploadBucket: env.uploadBucket,
          }),
        ]);

        return {
          id: row.photo.id,
          studentId: row.person.studentId,
          name: row.person.name,
          originalFilename: row.photo.originalFilename,
          mimeType: row.photo.mimeType,
          submittedAt: row.batch.submittedAt.toISOString(),
          reviewStatus: row.photo.reviewStatus,
          cropFree: row.photo.cropFree,
          quizCandidate: row.photo.quizCandidate,
          cameraLabel: metadata.cameraLabel,
          cameraModelLabel: metadata.cameraModelLabel,
          lensLabel: metadata.lensLabel,
          focalLabel: metadata.focalLength35
            ? `${roundedQuizAnswerMm(metadata.focalLength35)}mm eq`
            : "화각 정보 없음",
          resolutionLabel: metadata.resolutionLabel,
          fileSizeLabel: formatFileSizeLabel(originalSizeBytes),
          capturedAt: metadata.capturedAt,
          previewSrc: `/api/admin/media/${row.photo.id}`,
          originalUrl,
        };
      }),
    );

    return {
      configured: true,
      authenticated: true,
      settings: {
        activeOutingId: settings.activeOutingId,
        notices: settings.notices,
      },
      outings: outingSummaries,
      activeOuting: toOutingSummary(activeOuting),
      photos: adminPhotos,
      quizQuestions: quizRows.map((question) => ({
        id: question.id,
        photoId: question.photoId,
        order: question.order,
        prompt: `Q${question.order}`,
        answerMm: question.answerMm,
        answerAov: question.answerAov,
      })),
      preparedResults: activeOuting.mode === "gallery" ? null : await prepareResultsPayload(activeOuting.id),
      issues: [],
    };
  } catch (error) {
    return {
      ...mockAdmin([
        error instanceof Error ? error.message : "관리자 데이터를 불러오지 못했습니다.",
      ]),
      configured: true,
      authenticated,
    };
  }
}

export async function getPublicState() {
  const landing = await getLandingView();
  return {
    configured: landing.configured,
    currentPhase: landing.currentPhase,
    outing: landing.outing,
    phaseLabel: landing.phaseLabel,
    deadlineLabel: landing.deadlineLabel,
    notices: landing.notices,
    issues: landing.issues,
  };
}

export async function createSignedUploads(input: {
  studentId: string;
  name: string;
  files: Array<{ name: string; type: string }>;
}) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  if (input.files.length === 0 || input.files.length > 5) {
    throw new Error("사진은 1장 이상 5장 이하로 제출해야 합니다.");
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  if (!isPhaseOpen(activeOuting, "submission")) {
    throw new Error("현재는 사진 제출 기간이 아닙니다.");
  }

  const env = getOptionalServerEnv();
  const identity = normalizeIdentity(input.studentId, input.name);

  const uploads = await Promise.all(
    input.files.map(async (file) => {
      const extension =
        file.type === "image/jpeg" || file.type === "image/jpg"
          ? "jpg"
          : file.type.startsWith("image/heic") || file.type.startsWith("image/heif")
            ? "heic"
            : null;

      if (!extension) {
        throw new Error("JPEG 또는 HEIC 파일만 제출할 수 있습니다.");
      }

      const objectId = randomUUID();
      const path = `${activeOuting.slug}/${identity.key}/${objectId}.${extension}`;
      const signed = await createSignedUploadUrl({
        bucket: env.uploadBucket,
        key: path,
        contentType: file.type,
        expiresIn: 60 * 60,
      });

      return {
        path,
        url: signed.url,
        headers: signed.headers,
        type: file.type,
        name: file.name,
      };
    }),
  );

  return { uploads };
}

export async function finalizeSubmission(input: {
  studentId: string;
  name: string;
  uploadedFiles: Array<{ path: string; name: string; type: string }>;
}) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  if (input.uploadedFiles.length === 0 || input.uploadedFiles.length > 5) {
    throw new Error("사진은 최대 5장까지 제출할 수 있습니다.");
  }

  const db = getDb();
  const env = getOptionalServerEnv();
  const { activeOuting } = await ensureSettings();

  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  if (!isPhaseOpen(activeOuting, "submission")) {
    throw new Error("현재는 사진 제출 기간이 아닙니다.");
  }

  const person = await getOrCreatePerson(input.studentId, input.name);
  const [activeBatch] = await db
    .select()
    .from(submissionBatches)
    .where(
      and(
        eq(submissionBatches.outingId, activeOuting.id),
        eq(submissionBatches.personId, person.id),
        eq(submissionBatches.status, "active"),
      ),
    )
    .limit(1);

  if (activeBatch) {
    throw new Error("기존 제출이 있습니다. 먼저 취소한 뒤 다시 제출해 주세요.");
  }

  const editToken = createOpaqueToken();
  const batchId = randomUUID();
  const submittedAt = new Date();

  const photoRows: Array<typeof photos.$inferInsert> = [];
  const savedTokens: string[] = [];
  const identity = normalizeIdentity(input.studentId, input.name);
  try {
    for (const file of input.uploadedFiles) {
      if (!file.path.startsWith(`${activeOuting.slug}/${identity.key}/`)) {
        throw new Error("이번 출사에 업로드한 사진만 제출할 수 있습니다.");
      }
      const { buffer } = await downloadObject(env.uploadBucket, file.path);
      const metadata = await extractPhotoMetadata(buffer, file.name);
      const publicToken = createOpaqueToken();
      let publicPath: string | null = null;
      savedTokens.push(publicToken);
      if (activeOuting.mode === "gallery") {
        await savePhotoVariants(publicToken, buffer, file.type);
        publicPath = buildPublicPath(publicToken);
      } else {
        // 경연형에서는 검수용이므로 축소본을 만들지 못해도 제출은 받는다. 승인할 때 다시 만든다.
        await savePhotoVariants(publicToken, buffer, file.type).catch((error) => {
          console.error("검수용 축소본을 만들지 못했습니다.", error);
        });
      }
      photoRows.push({
        id: randomUUID(), outingId: activeOuting.id, submissionBatchId: batchId,
        originalPath: file.path, publicPath, mimeType: file.type, originalFilename: file.name,
        publicToken, exif: metadata.exif, cameraLabel: metadata.cameraLabel,
        focalLength: metadata.focalLength, focalLength35: metadata.focalLength35,
        reviewStatus: activeOuting.mode === "gallery" ? "approved" : "pending",
        cropFree: false, quizCandidate: false, createdAt: submittedAt,
      });
    }
    await db.transaction(async (tx) => {
      await tx.insert(submissionBatches).values({
        id: batchId, outingId: activeOuting.id, personId: person.id,
        editTokenHash: hashToken(editToken), status: "active", submittedAt, cancelledAt: null,
      });
      await tx.insert(photos).values(photoRows);
    });
  } catch (error) {
    await deletePhotoVariants(savedTokens).catch(() => undefined);
    throw error;
  }

  return {
    batchId,
    editToken,
    submittedAt: submittedAt.toISOString(),
  };
}

export async function lookupSubmission(
  studentId: string,
  name: string,
  editToken: string | undefined,
): Promise<SubmissionLookup> {
  if (!hasRuntimeBackend()) {
    return { found: false };
  }

  if (!editToken) {
    return { found: false };
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    return { found: false };
  }

  const identity = normalizeIdentity(studentId, name);
  const db = getDb();
  const [person] = await db
    .select()
    .from(people)
    .where(eq(people.normalizedKey, identity.key))
    .limit(1);

  if (!person) {
    return { found: false };
  }

  const [batch] = await db
    .select()
    .from(submissionBatches)
    .where(
      and(
        eq(submissionBatches.outingId, activeOuting.id),
        eq(submissionBatches.personId, person.id),
        eq(submissionBatches.editTokenHash, hashToken(editToken)),
      ),
    )
    .orderBy(desc(submissionBatches.submittedAt))
    .limit(1);

  if (!batch) {
    return { found: false };
  }

  const batchPhotos = await db
    .select()
    .from(photos)
    .where(eq(photos.submissionBatchId, batch.id))
    .orderBy(asc(photos.createdAt));

  return {
    found: true,
    batchId: batch.id,
    submittedAt: batch.submittedAt.toISOString(),
    status: batch.status as "active" | "cancelled",
    photos: batchPhotos.map((photo) => ({
      id: photo.id,
      filename: photo.originalFilename,
      mimeType: photo.mimeType,
      reviewStatus: photo.reviewStatus,
      cropFree: photo.cropFree,
      quizCandidate: photo.quizCandidate,
    })),
  };
}

export async function cancelSubmission(input: {
  studentId: string;
  name: string;
  editToken: string;
}) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  if (!isPhaseOpen(activeOuting, "submission")) {
    throw new Error("현재는 제출을 취소할 수 없습니다.");
  }

  const identity = normalizeIdentity(input.studentId, input.name);
  const db = getDb();
  const [person] = await db
    .select()
    .from(people)
    .where(eq(people.normalizedKey, identity.key))
    .limit(1);

  if (!person) {
    throw new Error("참가자 정보를 찾지 못했습니다.");
  }

  const [batch] = await db
    .select()
    .from(submissionBatches)
    .where(
      and(
        eq(submissionBatches.outingId, activeOuting.id),
        eq(submissionBatches.personId, person.id),
        eq(submissionBatches.editTokenHash, hashToken(input.editToken)),
        eq(submissionBatches.status, "active"),
      ),
    )
    .limit(1);

  if (!batch) {
    throw new Error("활성 제출을 찾지 못했습니다.");
  }

  await db
    .update(submissionBatches)
    .set({
      status: "cancelled",
      cancelledAt: new Date(),
    })
    .where(eq(submissionBatches.id, batch.id));
}

export async function submitVote(input: {
  studentId: string;
  name: string;
  selectedPhotoIds: string[];
  quizAnswersInput: Array<{
    questionId: string;
    guessedMm: number;
    guessedMultiplier: number;
  }>;
}) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  if (new Set(input.selectedPhotoIds).size !== 3) {
    throw new Error("투표는 서로 다른 사진 3장을 골라야 합니다.");
  }

  if (input.quizAnswersInput.length !== 3) {
    throw new Error("퀴즈 답은 정확히 3개 제출해야 합니다.");
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  if (!isPhaseOpen(activeOuting, "voting")) {
    throw new Error("현재는 투표와 퀴즈 기간이 아닙니다.");
  }

  const db = getDb();
  const person = await getOrCreatePerson(input.studentId, input.name);
  const [existingVote] = await db
    .select()
    .from(voteSessions)
    .where(
      and(
        eq(voteSessions.outingId, activeOuting.id),
        eq(voteSessions.personId, person.id),
      ),
    )
    .limit(1);

  if (existingVote) {
    throw new Error("이미 투표와 퀴즈를 제출했습니다.");
  }

  const approvedPhotos = await db
    .select({
      id: photos.id,
      ownerPersonId: submissionBatches.personId,
    })
    .from(photos)
    .innerJoin(
      submissionBatches,
      eq(photos.submissionBatchId, submissionBatches.id),
    )
    .where(and(eq(photos.outingId, activeOuting.id), eq(photos.reviewStatus, "approved")));

  const approvedPhotoMap = new Map(
    approvedPhotos.map((photo) => [photo.id, photo.ownerPersonId]),
  );
  for (const photoId of input.selectedPhotoIds) {
    const ownerPersonId = approvedPhotoMap.get(photoId);
    if (!ownerPersonId) {
      throw new Error("투표 대상이 아닌 사진이 포함되어 있습니다.");
    }

    if (ownerPersonId === person.id) {
      throw new Error("본인이 제출한 사진에는 투표할 수 없습니다.");
    }
  }

  const questions = await db
    .select()
    .from(quizQuestions)
    .where(eq(quizQuestions.outingId, activeOuting.id))
    .orderBy(asc(quizQuestions.order));

  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const answerIds = new Set(input.quizAnswersInput.map((answer) => answer.questionId));
  if (answerIds.size !== 3 || questions.some((question) => !answerIds.has(question.id))) {
    throw new Error("퀴즈 문항 3개에 모두 답해야 합니다.");
  }

  const sessionId = randomUUID();
  const submittedAt = new Date();
  await db.insert(voteSessions).values({
    id: sessionId,
    outingId: activeOuting.id,
    personId: person.id,
    submittedAt,
  });

  await db.insert(photoVotes).values(
    input.selectedPhotoIds.map((photoId) => ({
      voteSessionId: sessionId,
      photoId,
    })),
  );

  await db.insert(quizAnswers).values(
    input.quizAnswersInput.map((answer) => {
      const question = questionMap.get(answer.questionId);
      if (!question) {
        throw new Error("퀴즈 문항을 찾지 못했습니다.");
      }

      const errorDegrees = aovErrorForGuess(answer.guessedMm, question.answerMm);
      return {
        voteSessionId: sessionId,
        quizQuestionId: answer.questionId,
        guessedMm: answer.guessedMm,
        guessedMultiplier: answer.guessedMultiplier,
        errorDegrees,
        exactMatch: answer.guessedMm === question.answerMm,
      };
    }),
  );

  return {
    submittedAt: submittedAt.toISOString(),
  };
}

export async function updateEventSettings(input: {
  activeOutingId: string | null;
  outing: {
    id?: string | null;
    slug?: string | null;
    title: string;
    mode: OutingMode;
    submissionEndAt?: string | null;
    description: string;
    submissionStartAt: string | null;
    reviewStartAt: string | null;
    votingStartAt: string | null;
    resultsStartAt: string | null;
  };
}) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  const db = getDb();
  const now = new Date();
  const outingId = input.outing.id || randomUUID();
  const slug = slugify(input.outing.slug || input.outing.title);
  const phaseEnds = {
    ...deriveLegacyPhaseEnds(input.outing),
    ...(input.outing.mode === "gallery" ? { submissionEndAt: parseMaybeDate(input.outing.submissionEndAt) } : {}),
  };
  if (input.outing.mode === "gallery" && input.outing.submissionEndAt &&
      (!input.outing.submissionStartAt || new Date(input.outing.submissionEndAt) <= new Date(input.outing.submissionStartAt))) {
    throw new Error("제출 마감은 제출 시작 이후로 설정해 주세요.");
  }

  await db
    .insert(outings)
    .values({
      id: outingId,
      slug,
      mode: input.outing.mode,
      title: input.outing.title.trim(),
      description: input.outing.description.trim(),
      submissionStartAt: parseMaybeDate(input.outing.submissionStartAt),
      reviewStartAt: parseMaybeDate(input.outing.reviewStartAt),
      votingStartAt: parseMaybeDate(input.outing.votingStartAt),
      resultsStartAt: parseMaybeDate(input.outing.resultsStartAt),
      ...phaseEnds,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: outings.id,
      set: {
        slug,
        mode: input.outing.mode,
        title: input.outing.title.trim(),
        description: input.outing.description.trim(),
        submissionStartAt: parseMaybeDate(input.outing.submissionStartAt),
        reviewStartAt: parseMaybeDate(input.outing.reviewStartAt),
        votingStartAt: parseMaybeDate(input.outing.votingStartAt),
        resultsStartAt: parseMaybeDate(input.outing.resultsStartAt),
        ...phaseEnds,
        updatedAt: now,
      },
    });

  await db
    .update(eventSettings)
    .set({
      activeOutingId: input.activeOutingId ?? outingId,
      updatedAt: now,
    })
    .where(eq(eventSettings.id, SETTINGS_ROW_ID));

  return { outingId };
}

export async function deleteOuting(outingId: string) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  const db = getDb();
  const env = getOptionalServerEnv();
  const { settings } = await ensureSettings();

  const [outing] = await db.select().from(outings).where(eq(outings.id, outingId)).limit(1);
  if (!outing) {
    throw new Error("삭제할 출사를 찾지 못했습니다.");
  }

  const photoRows = await db
    .select({
      id: photos.id,
      originalPath: photos.originalPath,
      publicPath: photos.publicPath,
      publicToken: photos.publicToken,
    })
    .from(photos)
    .where(eq(photos.outingId, outingId));

  const voteSessionRows = await db
    .select({ id: voteSessions.id })
    .from(voteSessions)
    .where(eq(voteSessions.outingId, outingId));

  const voteSessionIds = voteSessionRows.map((row) => row.id);
  const originalPaths = photoRows.map((row) => row.originalPath);
  const publicPaths = photoRows
    .map((row) => row.publicPath)
    .filter((value): value is string => Boolean(value));

  if (voteSessionIds.length > 0) {
    await db.delete(photoVotes).where(inArray(photoVotes.voteSessionId, voteSessionIds));
    await db.delete(quizAnswers).where(inArray(quizAnswers.voteSessionId, voteSessionIds));
    await db.delete(voteSessions).where(inArray(voteSessions.id, voteSessionIds));
  }

  await db.delete(quizQuestions).where(eq(quizQuestions.outingId, outingId));
  await db.delete(publishedResults).where(eq(publishedResults.outingId, outingId));
  await db.delete(photos).where(eq(photos.outingId, outingId));
  await db.delete(submissionBatches).where(eq(submissionBatches.outingId, outingId));
  await db.delete(outings).where(eq(outings.id, outingId));

  await removeStorageObjects(env.uploadBucket, originalPaths);
  await removeStorageObjects(env.publicBucket, publicPaths);
  await deletePhotoVariants(photoRows.map((row) => row.publicToken));

  const remainingOutings = await db
    .select()
    .from(outings)
    .orderBy(desc(outings.createdAt));

  const nextActiveOutingId =
    settings.activeOutingId === outingId
      ? (remainingOutings[0]?.id ?? null)
      : settings.activeOutingId;

  await db
    .update(eventSettings)
    .set({
      activeOutingId: nextActiveOutingId,
      updatedAt: new Date(),
    })
    .where(eq(eventSettings.id, SETTINGS_ROW_ID));

  return {
    deletedOutingId: outingId,
    nextActiveOutingId,
  };
}

export async function updatePhotoReview(input: {
  photoId: string;
  reviewStatus: "pending" | "approved" | "rejected";
  cropFree: boolean;
  quizCandidate: boolean;
}) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  const db = getDb();
  const [photoRow] = await db
    .select({
      id: photos.id,
      outingId: photos.outingId,
      focalLength35: photos.focalLength35,
      focalLength: photos.focalLength,
      quizCandidate: photos.quizCandidate,
    })
    .from(photos)
    .where(eq(photos.id, input.photoId));

  if (!photoRow) {
    throw new Error("사진을 찾을 수 없습니다.");
  }

  const nextQuizCandidate = input.cropFree && input.quizCandidate;

  if (nextQuizCandidate && !photoRow.focalLength35 && !photoRow.focalLength) {
    throw new Error("메타데이터에 화각 정보가 없는 사진은 퀴즈 후보로 선택할 수 없습니다.");
  }

  if (nextQuizCandidate) {
    const [candidateCount] = await db
      .select({ value: sql<number>`count(*)` })
      .from(photos)
      .where(
        and(
          eq(photos.outingId, photoRow.outingId),
          eq(photos.quizCandidate, true),
          sql`${photos.id} <> ${photoRow.id}`,
        ),
      );

    if ((candidateCount?.value ?? 0) >= 3) {
      throw new Error("퀴즈 후보는 최대 3장까지 선택할 수 있습니다.");
    }
  }

  await db
    .update(photos)
    .set({
      reviewStatus: input.reviewStatus,
      cropFree: input.cropFree,
      quizCandidate: nextQuizCandidate,
    })
    .where(eq(photos.id, input.photoId));

  if (input.reviewStatus === "approved" || nextQuizCandidate) {
    await publishPhoto(input.photoId);
  }

  await syncQuizQuestionsForOuting(photoRow.outingId);
}

async function syncQuizQuestionsForOuting(outingId: string) {
  const db = getDb();
  const candidateRows = await db
    .select({
      id: photos.id,
      focalLength35: photos.focalLength35,
      focalLength: photos.focalLength,
    })
    .from(photos)
    .where(and(eq(photos.outingId, outingId), eq(photos.quizCandidate, true)))
    .orderBy(asc(photos.createdAt));

  await db.delete(quizQuestions).where(eq(quizQuestions.outingId, outingId));

  if (candidateRows.length !== 3) {
    return;
  }

  await db.insert(quizQuestions).values(
    candidateRows.map((row, index) => {
      const focal = row.focalLength35 ?? row.focalLength;
      if (!focal) {
        throw new Error("메타데이터에 화각 정보가 없는 사진은 퀴즈에 사용할 수 없습니다.");
      }

      const answerMm = roundedQuizAnswerMm(focal);
      return {
        id: randomUUID(),
        outingId,
        photoId: row.id,
        order: index + 1,
        answerMm,
        answerAov: diagonalAovFromFocalMm(answerMm),
        createdAt: new Date(),
      };
    }),
  );
}

export async function selectQuizPhotos(photoIds: string[]) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  if (photoIds.length !== 3 || new Set(photoIds).size !== 3) {
    throw new Error("퀴즈 사진은 정확히 3장 선택해야 합니다.");
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  const db = getDb();
  const candidateRows = await db
    .select()
    .from(photos)
    .where(and(eq(photos.outingId, activeOuting.id), inArray(photos.id, photoIds)));

  if (candidateRows.length !== 3) {
    throw new Error("선택한 사진을 찾을 수 없습니다.");
  }

  for (const row of candidateRows) {
    if (!row.cropFree) {
      throw new Error("퀴즈용 사진은 크롭이 없어야 합니다.");
    }
  }

  await db.delete(quizQuestions).where(eq(quizQuestions.outingId, activeOuting.id));
  await db.insert(quizQuestions).values(
    candidateRows.map((row, index) => {
      const focal = row.focalLength35 ?? row.focalLength;
      if (!focal) {
        throw new Error("메타데이터에 화각 정보가 없는 사진은 퀴즈에 사용할 수 없습니다.");
      }

      const answerMm = roundedQuizAnswerMm(focal);
      return {
        id: randomUUID(),
        outingId: activeOuting.id,
        photoId: row.id,
        order: index + 1,
        answerMm,
        answerAov: diagonalAovFromFocalMm(answerMm),
        createdAt: new Date(),
      };
    }),
  );

  await db
    .update(photos)
    .set({
      quizCandidate: false,
    })
    .where(eq(photos.outingId, activeOuting.id));

  await db
    .update(photos)
    .set({
      quizCandidate: true,
    })
    .where(and(eq(photos.outingId, activeOuting.id), inArray(photos.id, photoIds)));
}

export async function prepareResults() {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  if (activeOuting.mode === "gallery") throw new Error("갤러리형 출사에서는 결과 발표를 진행하지 않습니다.");

  return prepareResultsPayload(activeOuting.id);
}

export async function publishResults() {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  if (activeOuting.mode === "gallery") throw new Error("갤러리형 출사에서는 결과 발표를 진행하지 않습니다.");

  const db = getDb();
  const payload = await prepareResultsPayload(activeOuting.id);

  await db.delete(publishedResults).where(eq(publishedResults.outingId, activeOuting.id));
  await db.insert(publishedResults).values({
    id: randomUUID(),
    outingId: activeOuting.id,
    payload,
    publishedAt: new Date(),
  });

  return payload;
}

export async function getAdminPreview(photoId: string, size: ImageVariantSize) {
  if (!hasRuntimeBackend()) {
    return null;
  }

  const [photo] = await getDb().select().from(photos).where(eq(photos.id, photoId)).limit(1);
  if (!photo) {
    return null;
  }

  return (
    (await loadPhotoVariant(photo.publicToken, size)) ?? {
      originalUrl: await createStorageSignedUrl(photo.originalPath, getOptionalServerEnv().uploadBucket),
    }
  );
}

export async function getPublicAssetByToken(publicToken: string, size: ImageVariantSize) {
  if (!hasRuntimeBackend()) {
    return null;
  }

  const db = getDb();
  const env = getOptionalServerEnv();
  // 사진마다 호출되므로 공개 여부에 필요한 값을 한 번에 조회한다.
  const [photo] = await db
    .select({
      publicPath: photos.publicPath,
      reviewStatus: photos.reviewStatus,
      outingMode: outings.mode,
      batchStatus: submissionBatches.status,
    })
    .from(photos)
    .leftJoin(outings, eq(photos.outingId, outings.id))
    .leftJoin(submissionBatches, eq(photos.submissionBatchId, submissionBatches.id))
    .where(eq(photos.publicToken, publicToken))
    .limit(1);

  if (!photo?.publicPath) {
    return null;
  }

  const isGallery = photo.outingMode === "gallery";
  if (isGallery && (photo.batchStatus !== "active" || photo.reviewStatus !== "approved")) {
    return null;
  }
  // 축소본을 만들기 전의 사진은 예전 JPEG 공개본을 보낸다.
  const variant = await loadPhotoVariant(publicToken, size);
  const asset = variant ?? (await downloadObject(env.publicBucket, photo.publicPath));

  return {
    filename: `photo-${publicToken}.${variant ? "avif" : "jpg"}`,
    buffer: asset.buffer,
    contentType: asset.contentType ?? (variant ? "image/avif" : "image/jpeg"),
    cacheControl: isGallery ? "private, max-age=300" : "public, max-age=3600, stale-while-revalidate=86400",
  };
}
