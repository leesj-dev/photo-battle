import type { EventPhase, OutingSchedule } from "@/lib/types";

const PHASE_WINDOW_KEYS: Record<
  EventPhase,
  {
    label: string;
    startKey: keyof OutingSchedule;
  }
> = {
  submission: {
    label: "사진 제출",
    startKey: "submissionStartAt",
  },
  review: {
    label: "관리자 검수",
    startKey: "reviewStartAt",
  },
  voting: {
    label: "투표와 퀴즈",
    startKey: "votingStartAt",
  },
  results: {
    label: "결과 발표",
    startKey: "resultsStartAt",
  },
};

const PHASE_ORDER: EventPhase[] = ["submission", "review", "voting", "results"];

export type PhaseAccessState = "unscheduled" | "upcoming" | "open" | "ended";

export interface PhaseAccessInfo {
  state: PhaseAccessState;
  label: string;
  title: string;
  description: string;
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString("ko-KR", {
    dateStyle: "long",
    timeStyle: "short",
  });
}

export function getPhaseAccessInfo(
  outing: OutingSchedule | null,
  phase: EventPhase,
  now = new Date(),
): PhaseAccessInfo {
  const config = PHASE_WINDOW_KEYS[phase];

  if (!outing) {
    return {
      state: "unscheduled",
      label: config.label,
      title: "일정이 아직 없습니다",
      description: `${config.label} 일정을 관리자 페이지에서 먼저 설정해 주세요.`,
    };
  }

  const startAt = outing[config.startKey];
  const nextPhase = PHASE_ORDER[PHASE_ORDER.indexOf(phase) + 1];
  const endAt = nextPhase ? outing[PHASE_WINDOW_KEYS[nextPhase].startKey] : null;

  if (!startAt) {
    return {
      state: "unscheduled",
      label: config.label,
      title: "일정이 아직 없습니다",
      description: `${config.label} 일정을 관리자 페이지에서 먼저 설정해 주세요.`,
    };
  }

  if (startAt && now < new Date(startAt)) {
    return {
      state: "upcoming",
      label: config.label,
      title: "아직 기간이 아닙니다",
      description: `${config.label} 기간은 ${formatDateTime(startAt)}부터 시작됩니다.`,
    };
  }

  if (endAt && now >= new Date(endAt)) {
    return {
      state: "ended",
      label: config.label,
      title: "기간이 종료되었습니다",
      description: `${config.label} 기간은 ${formatDateTime(endAt)}에 종료되었습니다.`,
    };
  }

  return {
    state: "open",
    label: config.label,
    title: `${config.label} 진행 중`,
    description: `${config.label} 기간입니다.`,
  };
}
