import { AWARD_SLOT_ORDER } from "@/lib/constants";
import type {
  AwardSlotResult,
  PublishedResultsPayload,
  PublicPhoto,
} from "@/lib/types";

const FULL_FRAME_DIAGONAL_MM = 43.2666;
export const PHONE_BASE_FOCAL_MM = 24;

export function diagonalAovFromFocalMm(focalMm: number) {
  return (
    (2 * Math.atan(FULL_FRAME_DIAGONAL_MM / (2 * focalMm)) * 180) / Math.PI
  );
}

export function multiplierFromFocalMm(focalMm: number) {
  return Number((focalMm / PHONE_BASE_FOCAL_MM).toFixed(2));
}

export function focalMmFromMultiplier(multiplier: number) {
  return Number((multiplier * PHONE_BASE_FOCAL_MM).toFixed(1));
}

export function roundedQuizAnswerMm(value: number) {
  return Math.round(value);
}

export function aovErrorForGuess(guessMm: number, answerMm: number) {
  return Math.abs(
    diagonalAovFromFocalMm(guessMm) - diagonalAovFromFocalMm(answerMm),
  );
}

interface VoteRankingEntry {
  personId: string;
  studentId: string;
  name: string;
  votes: number;
  photoId: string;
}

interface QuizRankingEntry {
  personId: string;
  studentId: string;
  name: string;
  totalError: number;
  exactMatches: number;
  submittedAt: string;
}

export function buildAwards(
  payload: Omit<PublishedResultsPayload, "awards">,
  photoMap: Map<string, PublicPhoto>,
) {
  const awardedPeople = new Set<string>();
  const awards: AwardSlotResult[] = [];

  for (const slot of AWARD_SLOT_ORDER) {
    if (slot.category === "vote") {
      const winner = payload.voteRanking.find(
        (entry) => !awardedPeople.has(entry.personId),
      );

      if (!winner) {
        continue;
      }

      awardedPeople.add(winner.personId);
      awards.push({
        slot: slot.slot,
        category: "vote",
        title: slot.title,
        winnerName: winner.name,
        winnerStudentId: winner.studentId,
        scoreLabel: `${winner.votes}표`,
        photo: photoMap.get(winner.photoId),
      });
      continue;
    }

    const winner = payload.quizRanking.find(
      (entry) => !awardedPeople.has(entry.personId),
    );

    if (!winner) {
      continue;
    }

    awardedPeople.add(winner.personId);
    awards.push({
      slot: slot.slot,
      category: "quiz",
      title: slot.title,
      winnerName: winner.name,
      winnerStudentId: winner.studentId,
      scoreLabel: `총 오차 ${winner.totalError.toFixed(2)}도`,
    });
  }

  return awards;
}

export function sortVoteRanking(entries: VoteRankingEntry[]) {
  return [...entries].sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
}

export function sortQuizRanking(entries: QuizRankingEntry[]) {
  return [...entries].sort((a, b) => {
    if (a.totalError !== b.totalError) {
      return a.totalError - b.totalError;
    }

    if (a.exactMatches !== b.exactMatches) {
      return b.exactMatches - a.exactMatches;
    }

    return new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime();
  });
}
