import type { EventPhase } from "@/lib/types";

export const EVENT_TITLE = "PHOTO BATTLE";
export const EVENT_SUBTITLE = "출사 사진 투표와 풀프레임 환산 화각 퀴즈";
export const SETTINGS_ROW_ID = "singleton";
export const EDIT_TOKEN_COOKIE = "photo-battle-edit-token";
export const ADMIN_COOKIE = "photo-battle-admin";
export const DEFAULT_PHASE: EventPhase = "submission";
export const DEFAULT_NOTICES = [
  "출사에 참여하지 않았더라도 이번 이벤트에 참여할 수 있습니다.",
  "반드시 본인이 직접 촬영한 사진이어야 하며, 인당 최대 5장까지 제출할 수 있습니다.",
  "메타데이터가 포함된 원본을 제출해야 합니다. 카메라와 렌즈 정보가 보이는지 확인 후 제출해 주세요.",
  "보정과 경미한 AI 수정은 허용되지만, 원본에 없던 내용을 과도하게 삽입한 사진은 제외됩니다.",
  "투표와 퀴즈 당첨자가 중복되면 투표 1위 → 퀴즈 1위 → 투표 2위 → 퀴즈 2위 순으로 차순위를 올립니다.",
  "화각 퀴즈는 메타데이터 기반이며, 크롭되지 않은 사진 3장만 선정합니다.",
];
export const AWARD_SLOT_ORDER = [
  { slot: "vote-1", category: "vote", title: "투표 1위" },
  { slot: "quiz-1", category: "quiz", title: "퀴즈 1위" },
  { slot: "vote-2", category: "vote", title: "투표 2위" },
  { slot: "quiz-2", category: "quiz", title: "퀴즈 2위" },
] as const;

export const PHASE_LABELS: Record<EventPhase, string> = {
  submission: "Phase 1. 사진 제출",
  review: "Phase 2. 관리자 검수",
  voting: "Phase 3. 투표와 화각 퀴즈",
  results: "Phase 4. 결과 발표",
};

export const MOCK_OUTING_SCHEDULE = {
  submissionStartAt: "2026-04-01T00:00:00.000Z",
  submissionEndAt: "2026-04-07T14:00:00.000Z",
  reviewStartAt: "2026-04-07T14:00:00.000Z",
  reviewEndAt: "2026-04-10T14:00:00.000Z",
  votingStartAt: "2026-04-10T14:00:00.000Z",
  votingEndAt: "2026-04-14T14:00:00.000Z",
  resultsStartAt: "2026-04-14T14:00:00.000Z",
  resultsEndAt: null,
} as const;
