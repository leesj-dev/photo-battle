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
  return Math.round(multiplier * PHONE_BASE_FOCAL_MM);
}

export function roundedQuizAnswerMm(value: number) {
  return Math.round(value);
}

export function aovErrorForGuess(guessMm: number, answerMm: number) {
  return Math.abs(
    diagonalAovFromFocalMm(guessMm) - diagonalAovFromFocalMm(answerMm),
  );
}

export function formatAverageQuizError(totalError: number, questionCount: number) {
  if (questionCount <= 0) {
    return "-";
  }

  return `${(totalError / questionCount).toFixed(2)}°`;
}

interface VoteRankingSortable {
  personId: string;
  studentId: string;
  name: string;
  votes: number;
  totalVotesReceived: number;
  photoId: string;
}

interface QuizRankingSortable {
  personId: string;
  studentId: string;
  name: string;
  totalError: number;
  exactMatches: number;
  submittedAt: string;
}

function findNextUnawardedEntry<T extends { personId: string }>(
  entries: T[],
  awardedPeople: Set<string>,
) {
  return entries.find((entry) => !awardedPeople.has(entry.personId));
}

function hasVoteTieForAward(
  voteAwardWinners: PublishedResultsPayload["voteRanking"][number][],
  winner: PublishedResultsPayload["voteRanking"][number],
) {
  return voteAwardWinners.some(
    (entry) => entry.personId !== winner.personId && entry.votes === winner.votes,
  );
}

export function buildAwards(
  payload: Omit<PublishedResultsPayload, "awards">,
  photoMap: Map<string, PublicPhoto>,
) {
  const awardedPeople = new Set<string>();
  const awards: AwardSlotResult[] = [];
  const voteAwardWinners: Array<{
    awardIndex: number;
    winner: PublishedResultsPayload["voteRanking"][number];
  }> = [];

  for (const slot of AWARD_SLOT_ORDER) {
    if (slot.category === "vote") {
      const winner = findNextUnawardedEntry(payload.voteRanking, awardedPeople);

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
      voteAwardWinners.push({
        awardIndex: awards.length - 1,
        winner,
      });
      continue;
    }

    const winner = findNextUnawardedEntry(payload.quizRanking, awardedPeople);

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
      scoreLabel: `평균 오차 ${formatAverageQuizError(
        winner.totalError,
        payload.quizQuestions.length,
      )}`,
    });
  }

  const displayedVoteWinners = voteAwardWinners.map((entry) => entry.winner);
  for (const { awardIndex, winner } of voteAwardWinners) {
    if (!hasVoteTieForAward(displayedVoteWinners, winner)) {
      continue;
    }

    awards[awardIndex] = {
      ...awards[awardIndex],
      secondaryScoreLabel: `총 득표 ${winner.totalVotesReceived}표`,
    };
  }

  return awards;
}

export function sortVoteRanking<T extends VoteRankingSortable>(entries: T[]) {
  return [...entries].sort((a, b) => {
    if (a.votes !== b.votes) {
      return b.votes - a.votes;
    }

    if (a.totalVotesReceived !== b.totalVotesReceived) {
      return b.totalVotesReceived - a.totalVotesReceived;
    }

    return (
      a.name.localeCompare(b.name) ||
      a.studentId.localeCompare(b.studentId) ||
      a.photoId.localeCompare(b.photoId)
    );
  });
}

export function sortQuizRanking<T extends QuizRankingSortable>(entries: T[]) {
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
