import "server-only";

import { randomUUID } from "node:crypto";

import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";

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
import { createPublicImageBuffer } from "@/lib/image";
import { createOpaqueToken, hashToken, normalizeIdentity } from "@/lib/identity";
import {
  aovErrorForGuess,
  buildAwards,
  diagonalAovFromFocalMm,
  roundedQuizAnswerMm,
  sortQuizRanking,
  sortVoteRanking,
} from "@/lib/quiz";
import { getServerSupabase } from "@/lib/supabase/server";
import type {
  AdminDashboardView,
  AdminPhotoEntry,
  EventPhase,
  LandingView,
  OutingSchedule,
  OutingSummary,
  PublishedResultsPayload,
  PublicPhoto,
  ResultsView,
  SubmissionLookup,
  VoteView,
} from "@/lib/types";

type OutingRow = typeof outings.$inferSelect;

const PHASE_WINDOWS: Array<{
  phase: EventPhase;
  startKey: keyof OutingSchedule;
  endKey: keyof OutingSchedule;
}> = [
  {
    phase: "submission",
    startKey: "submissionStartAt",
    endKey: "submissionEndAt",
  },
  {
    phase: "review",
    startKey: "reviewStartAt",
    endKey: "reviewEndAt",
  },
  {
    phase: "voting",
    startKey: "votingStartAt",
    endKey: "votingEndAt",
  },
  {
    phase: "results",
    startKey: "resultsStartAt",
    endKey: "resultsEndAt",
  },
];

function buildPlaceholderImage(label: string, accent: string) {
  const safeLabel = label.replaceAll("&", "&amp;");
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" role="img" aria-label="${safeLabel}">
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
      <text x="180" y="120" fill="rgba(255,255,255,0.72)" font-family="Helvetica, Arial, sans-serif" font-size="28">ANONYMIZED PREVIEW</text>
      <text x="180" y="920" fill="white" font-family="Helvetica, Arial, sans-serif" font-size="96" font-weight="700">${safeLabel}</text>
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
  id: "mock-outing",
  slug: "sample-outing",
  title: "샘플 출사",
  description: "반복 운영 가능한 출사 항목 예시",
  submissionStartAt: MOCK_OUTING_SCHEDULE.submissionStartAt,
  submissionEndAt: MOCK_OUTING_SCHEDULE.submissionEndAt,
  reviewStartAt: MOCK_OUTING_SCHEDULE.reviewStartAt,
  reviewEndAt: MOCK_OUTING_SCHEDULE.reviewEndAt,
  votingStartAt: MOCK_OUTING_SCHEDULE.votingStartAt,
  votingEndAt: MOCK_OUTING_SCHEDULE.votingEndAt,
  resultsStartAt: MOCK_OUTING_SCHEDULE.resultsStartAt,
  resultsEndAt: MOCK_OUTING_SCHEDULE.resultsEndAt,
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

function outingWindow(row: OutingRow, phase: EventPhase) {
  const config = PHASE_WINDOWS.find((entry) => entry.phase === phase)!;
  return {
    start: row[config.startKey] as Date | null,
    end: row[config.endKey] as Date | null,
  };
}

function resolveOutingPhase(row: OutingRow, now = new Date()): EventPhase {
  for (const config of PHASE_WINDOWS) {
    const start = row[config.startKey] as Date | null;
    const end = row[config.endKey] as Date | null;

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
  const end = row.resultsEndAt;

  if (start && now < start) {
    return false;
  }

  if (end && now >= end) {
    return false;
  }

  return true;
}

function toOutingSummary(row: OutingRow, now = new Date()): OutingSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    submissionStartAt: toIso(row.submissionStartAt),
    submissionEndAt: toIso(row.submissionEndAt),
    reviewStartAt: toIso(row.reviewStartAt),
    reviewEndAt: toIso(row.reviewEndAt),
    votingStartAt: toIso(row.votingStartAt),
    votingEndAt: toIso(row.votingEndAt),
    resultsStartAt: toIso(row.resultsStartAt),
    resultsEndAt: toIso(row.resultsEndAt),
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
    return `${labels[phase]} 시작 · ${start.toLocaleString("ko-KR")}`;
  }

  if (end) {
    return `${labels[phase]} · ${end.toLocaleString("ko-KR")}`;
  }

  if (start) {
    return `${labels[phase]} 시작 · ${start.toLocaleString("ko-KR")}`;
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
      { label: "투표 선택", value: "정확히 3장" },
      { label: "퀴즈 문항", value: "3문항" },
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
        prompt: "Q1. 이 사진의 풀프레임 환산 화각(mm)을 입력하세요.",
        answerMm: 35,
        answerAov: diagonalAovFromFocalMm(35),
      },
      {
        id: "mock-q2",
        photoId: "mock-2",
        order: 2,
        prompt: "Q2. 이 사진의 풀프레임 환산 화각(mm)을 입력하세요.",
        answerMm: 24,
        answerAov: diagonalAovFromFocalMm(24),
      },
      {
        id: "mock-q3",
        photoId: "mock-3",
        order: 3,
        prompt: "Q3. 이 사진의 풀프레임 환산 화각(mm)을 입력하세요.",
        answerMm: 85,
        answerAov: diagonalAovFromFocalMm(85),
      },
    ],
    issues,
  };
}

function mockResults(issues = defaultIssues()): ResultsView {
  return {
    configured: false,
    published: false,
    currentPhase: "results",
    outing: mockOuting,
    phaseLabel: PHASE_LABELS.results,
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
        scoreLabel: "총 오차 1.12도",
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
      focalLabel: photo.focalLabel,
      cameraLabel: "Canon / EF 35mm",
      originalPreviewUrl: photo.imageSrc,
      publicPreviewUrl: photo.imageSrc,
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

  await db
    .insert(outings)
    .values({
      id: defaultOutingId,
      slug: "default-outing",
      title: "기본 출사",
      description: "반복 운영을 위한 기본 출사 항목",
      submissionStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.submissionStartAt),
      submissionEndAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.submissionEndAt),
      reviewStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.reviewStartAt),
      reviewEndAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.reviewEndAt),
      votingStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.votingStartAt),
      votingEndAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.votingEndAt),
      resultsStartAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.resultsStartAt),
      resultsEndAt: parseMaybeDate(MOCK_OUTING_SCHEDULE.resultsEndAt),
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing();

  await db
    .insert(eventSettings)
    .values({
      id: SETTINGS_ROW_ID,
      title: EVENT_TITLE,
      subtitle: EVENT_SUBTITLE,
      activeOutingId: defaultOutingId,
      notices: DEFAULT_NOTICES,
      updatedAt: now,
    })
    .onConflictDoNothing();

  const [settings] = await db
    .select()
    .from(eventSettings)
    .where(eq(eventSettings.id, SETTINGS_ROW_ID))
    .limit(1);

  if (!settings) {
    throw new Error("Event settings row could not be loaded.");
  }

  const outingRows = await db.select().from(outings).orderBy(desc(outings.createdAt));
  const activeOuting =
    outingRows.find((row) => row.id === settings.activeOutingId) ?? outingRows[0] ?? null;

  if (activeOuting && settings.activeOutingId !== activeOuting.id) {
    await db
      .update(eventSettings)
      .set({
        activeOutingId: activeOuting.id,
        updatedAt: new Date(),
      })
      .where(eq(eventSettings.id, SETTINGS_ROW_ID));
  }

  return {
    settings: {
      ...settings,
      activeOutingId: activeOuting?.id ?? null,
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
  const supabase = getServerSupabase();
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, 60 * 60);

  if (error) {
    throw error;
  }

  return data.signedUrl;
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

async function createOrUpdatePublicCopy(photoId: string) {
  const db = getDb();
  const env = getOptionalServerEnv();
  const supabase = getServerSupabase();

  const [row] = await db.select().from(photos).where(eq(photos.id, photoId)).limit(1);

  if (!row) {
    throw new Error("Photo not found.");
  }

  const { data, error } = await supabase.storage
    .from(env.uploadBucket)
    .download(row.originalPath);

  if (error || !data) {
    throw error ?? new Error("Original file download failed.");
  }

  const buffer = Buffer.from(await data.arrayBuffer());
  const publicAsset = await createPublicImageBuffer(buffer, row.mimeType);
  const publicPath = `public/${row.publicToken}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(env.publicBucket)
    .upload(publicPath, publicAsset.data, {
      upsert: true,
      contentType: publicAsset.contentType,
    });

  if (uploadError) {
    throw uploadError;
  }

  await db.update(photos).set({ publicPath }).where(eq(photos.id, photoId));
  return publicPath;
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

  const publicPhotos = await buildPublicPhotosFromRows(
    approvedRows.map(({ photo }) => ({
      id: photo.id,
      publicToken: photo.publicToken,
      publicPath: photo.publicPath,
      focalLength35: photo.focalLength35,
    })),
  );
  const photoMap = new Map(publicPhotos.map((photo) => [photo.id, photo]));

  const voteRows = await db
    .select({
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

  const voteCounts = new Map<string, number>();
  for (const row of voteRows) {
    voteCounts.set(row.photoId, (voteCounts.get(row.photoId) ?? 0) + 1);
  }

  const voteRanking = sortVoteRanking(
    approvedRows.map(({ photo, person }) => ({
      personId: person.id,
      studentId: person.studentId,
      name: person.name,
      votes: voteCounts.get(photo.id) ?? 0,
      photoId: photo.id,
    })),
  );

  const quizAnswersBySession = new Map<
    string,
    Array<{ errorDegrees: number; exactMatch: boolean }>
  >();
  for (const row of quizAnswerRows) {
    const list = quizAnswersBySession.get(row.quiz_answers.voteSessionId) ?? [];
    list.push({
      errorDegrees: row.quiz_answers.errorDegrees,
      exactMatch: row.quiz_answers.exactMatch,
    });
    quizAnswersBySession.set(row.quiz_answers.voteSessionId, list);
  }

  const quizRanking = sortQuizRanking(
    voteSessionRows.map(({ session, person }) => {
      const answers = quizAnswersBySession.get(session.id) ?? [];
      return {
        personId: person.id,
        studentId: person.studentId,
        name: person.name,
        totalError: answers.reduce((sum, entry) => sum + entry.errorDegrees, 0),
        exactMatches: answers.filter((entry) => entry.exactMatch).length,
        submittedAt: session.submittedAt.toISOString(),
      };
    }),
  );

  const basePayload = {
    generatedAt: new Date().toISOString(),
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
      .where(and(eq(photos.outingId, activeOuting.id), eq(photos.reviewStatus, "approved")))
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
        prompt: `Q${question.order}. 이 사진의 풀프레임 환산 화각(mm)을 입력하세요.`,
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

export async function getResultsView(): Promise<ResultsView> {
  if (!hasRuntimeBackend()) {
    return mockResults();
  }

  try {
    const db = getDb();
    const { activeOuting } = await ensureSettings();

    if (!activeOuting) {
      return {
        ...mockResults([]),
        configured: true,
        outing: null,
        issues: ["활성 출사가 없습니다."],
      };
    }

    const outingSummary = toOutingSummary(activeOuting);
    const [published] = await db
      .select()
      .from(publishedResults)
      .where(eq(publishedResults.outingId, activeOuting.id))
      .orderBy(desc(publishedResults.publishedAt))
      .limit(1);

    return {
      configured: true,
      published: Boolean(published && outingSummary.resolvedPhase === "results"),
      currentPhase: outingSummary.resolvedPhase,
      outing: outingSummary,
      phaseLabel: PHASE_LABELS[outingSummary.resolvedPhase],
      awards:
        published && outingSummary.resolvedPhase === "results"
          ? published.payload.awards
          : [],
      issues: [],
    };
  } catch (error) {
    return mockResults([
      error instanceof Error ? error.message : "결과를 불러오지 못했습니다.",
    ]);
  }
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

    const adminPhotos: AdminPhotoEntry[] = [];
    for (const row of rows) {
      const originalPreviewUrl = await createStorageSignedUrl(
        row.photo.originalPath,
        env.uploadBucket,
      );
      adminPhotos.push({
        id: row.photo.id,
        studentId: row.person.studentId,
        name: row.person.name,
        originalFilename: row.photo.originalFilename,
        mimeType: row.photo.mimeType,
        submittedAt: row.batch.submittedAt.toISOString(),
        reviewStatus: row.photo.reviewStatus,
        cropFree: row.photo.cropFree,
        quizCandidate: row.photo.quizCandidate,
        focalLabel: row.photo.focalLength35
          ? `${roundedQuizAnswerMm(row.photo.focalLength35)}mm eq`
          : "화각 정보 없음",
        cameraLabel: row.photo.cameraLabel || "메타데이터 없음",
        originalPreviewUrl,
        publicPreviewUrl: row.photo.publicPath
          ? `/api/media/${row.photo.publicToken}`
          : buildPlaceholderImage("Pending", "#3a3a3a"),
      });
    }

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
      preparedResults: null,
      issues: [],
    };
  } catch (error) {
    return mockAdmin([
      error instanceof Error ? error.message : "관리자 데이터를 불러오지 못했습니다.",
    ]);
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
    throw new Error("Supabase backend is not configured.");
  }

  if (input.files.length === 0 || input.files.length > 5) {
    throw new Error("사진은 1장 이상 5장 이하로 제출해야 합니다.");
  }

  const { activeOuting } = await ensureSettings();
  if (!activeOuting) {
    throw new Error("활성 출사가 없습니다.");
  }

  const env = getOptionalServerEnv();
  const supabase = getServerSupabase();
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
      const { data, error } = await supabase.storage
        .from(env.uploadBucket)
        .createSignedUploadUrl(path);

      if (error || !data) {
        throw error ?? new Error("Signed upload URL generation failed.");
      }

      return {
        path,
        token: data.token,
        bucket: env.uploadBucket,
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
  const supabase = getServerSupabase();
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

  await db.insert(submissionBatches).values({
    id: batchId,
    outingId: activeOuting.id,
    personId: person.id,
    editTokenHash: hashToken(editToken),
    status: "active",
    submittedAt,
    cancelledAt: null,
  });

  for (const file of input.uploadedFiles) {
    const { data, error } = await supabase.storage
      .from(env.uploadBucket)
      .download(file.path);

    if (error || !data) {
      throw error ?? new Error("업로드한 원본 파일을 다시 읽지 못했습니다.");
    }

    const buffer = Buffer.from(await data.arrayBuffer());
    const metadata = await extractPhotoMetadata(buffer);

    await db.insert(photos).values({
      id: randomUUID(),
      outingId: activeOuting.id,
      submissionBatchId: batchId,
      originalPath: file.path,
      publicPath: null,
      mimeType: file.type,
      originalFilename: file.name,
      publicToken: createOpaqueToken(),
      exif: metadata.exif,
      cameraLabel: metadata.cameraLabel,
      focalLength: metadata.focalLength,
      focalLength35: metadata.focalLength35,
      reviewStatus: "pending",
      cropFree: false,
      quizCandidate: false,
      createdAt: submittedAt,
    });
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
    .select({ id: photos.id })
    .from(photos)
    .where(and(eq(photos.outingId, activeOuting.id), eq(photos.reviewStatus, "approved")));

  const approvedPhotoIds = new Set(approvedPhotos.map((photo) => photo.id));
  for (const photoId of input.selectedPhotoIds) {
    if (!approvedPhotoIds.has(photoId)) {
      throw new Error("투표 대상이 아닌 사진이 포함되어 있습니다.");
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
  notices: string[];
  outing: {
    id?: string | null;
    slug?: string | null;
    title: string;
    description: string;
    submissionStartAt: string | null;
    submissionEndAt: string | null;
    reviewStartAt: string | null;
    reviewEndAt: string | null;
    votingStartAt: string | null;
    votingEndAt: string | null;
    resultsStartAt: string | null;
    resultsEndAt: string | null;
  };
}) {
  if (!hasRuntimeBackend()) {
    throw new Error("Backend is not configured.");
  }

  const db = getDb();
  const now = new Date();
  const outingId = input.outing.id || randomUUID();
  const slug = slugify(input.outing.slug || input.outing.title);

  await db
    .insert(outings)
    .values({
      id: outingId,
      slug,
      title: input.outing.title.trim(),
      description: input.outing.description.trim(),
      submissionStartAt: parseMaybeDate(input.outing.submissionStartAt),
      submissionEndAt: parseMaybeDate(input.outing.submissionEndAt),
      reviewStartAt: parseMaybeDate(input.outing.reviewStartAt),
      reviewEndAt: parseMaybeDate(input.outing.reviewEndAt),
      votingStartAt: parseMaybeDate(input.outing.votingStartAt),
      votingEndAt: parseMaybeDate(input.outing.votingEndAt),
      resultsStartAt: parseMaybeDate(input.outing.resultsStartAt),
      resultsEndAt: parseMaybeDate(input.outing.resultsEndAt),
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: outings.id,
      set: {
        slug,
        title: input.outing.title.trim(),
        description: input.outing.description.trim(),
        submissionStartAt: parseMaybeDate(input.outing.submissionStartAt),
        submissionEndAt: parseMaybeDate(input.outing.submissionEndAt),
        reviewStartAt: parseMaybeDate(input.outing.reviewStartAt),
        reviewEndAt: parseMaybeDate(input.outing.reviewEndAt),
        votingStartAt: parseMaybeDate(input.outing.votingStartAt),
        votingEndAt: parseMaybeDate(input.outing.votingEndAt),
        resultsStartAt: parseMaybeDate(input.outing.resultsStartAt),
        resultsEndAt: parseMaybeDate(input.outing.resultsEndAt),
        updatedAt: now,
      },
    });

  await db
    .update(eventSettings)
    .set({
      activeOutingId: input.activeOutingId ?? outingId,
      notices: input.notices.filter(Boolean),
      updatedAt: now,
    })
    .where(eq(eventSettings.id, SETTINGS_ROW_ID));

  return { outingId };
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
  await db
    .update(photos)
    .set({
      reviewStatus: input.reviewStatus,
      cropFree: input.cropFree,
      quizCandidate:
        input.reviewStatus === "approved" && input.cropFree && input.quizCandidate,
    })
    .where(eq(photos.id, input.photoId));

  if (input.reviewStatus === "approved") {
    await createOrUpdatePublicCopy(input.photoId);
  }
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
    if (row.reviewStatus !== "approved" || !row.cropFree) {
      throw new Error("퀴즈용 사진은 승인되고 크롭이 없어야 합니다.");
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

export async function getPublicAssetByToken(publicToken: string) {
  if (!hasRuntimeBackend()) {
    return null;
  }

  const db = getDb();
  const env = getOptionalServerEnv();
  const supabase = getServerSupabase();
  const [photo] = await db
    .select()
    .from(photos)
    .where(eq(photos.publicToken, publicToken))
    .limit(1);

  if (!photo?.publicPath) {
    return null;
  }

  const { data, error } = await supabase.storage
    .from(env.publicBucket)
    .download(photo.publicPath);

  if (error || !data) {
    throw error ?? new Error("Public asset download failed.");
  }

  return {
    filename: `photo-${publicToken}.jpg`,
    buffer: Buffer.from(await data.arrayBuffer()),
    contentType: "image/jpeg",
  };
}
