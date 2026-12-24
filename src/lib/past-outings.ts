import type { OutingSummary } from "@/lib/types";

/** 학생에게 보여줄 지난 출사를 최근 순으로 고른다. */
export function selectPastOutings<
  T extends Pick<OutingSummary, "id" | "mode" | "resolvedPhase" | "submissionStartAt">,
>(
  outings: T[],
  activeOutingId: string | null,
  outingIdsWithPhotos: Set<string>,
  publishedOutingIds: Set<string>,
) {
  return outings
    .filter((outing) => {
      if (outing.id === activeOutingId) return false;
      return outing.mode === "gallery"
        ? outingIdsWithPhotos.has(outing.id)
        : outing.resolvedPhase === "results" && publishedOutingIds.has(outing.id);
    })
    .sort((left, right) =>
      (right.submissionStartAt ?? "").localeCompare(left.submissionStartAt ?? ""),
    );
}
