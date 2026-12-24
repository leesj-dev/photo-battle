import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { PhotoGallery } from "../src/components/photo-gallery";
import { getPhaseAccessInfo } from "../src/lib/phase-access";
import type { OutingSummary, GalleryPhoto } from "../src/lib/types";

const outing: OutingSummary = {
  id: "outing-2", slug: "2026-2", title: "2026-2 정기출사", description: "",
  mode: "gallery", resolvedPhase: "submission", isLive: true,
  submissionStartAt: "2026-10-01T00:00:00Z", submissionEndAt: "2026-11-01T00:00:00Z",
  reviewStartAt: "2026-10-02T00:00:00Z", votingStartAt: "2026-10-03T00:00:00Z", resultsStartAt: "2026-10-04T00:00:00Z",
};

test("갤러리형은 경연 일정을 무시하고 제출 시작과 마감만 적용한다", () => {
  assert.equal(getPhaseAccessInfo(outing, "submission", new Date("2026-09-30T23:59:59Z")).state, "upcoming");
  assert.equal(getPhaseAccessInfo(outing, "submission", new Date(outing.submissionStartAt!)).state, "open");
  assert.equal(getPhaseAccessInfo(outing, "submission", new Date("2026-10-18T00:00:00Z")).state, "open");
  assert.equal(getPhaseAccessInfo(outing, "submission", new Date(outing.submissionEndAt!)).state, "ended");
});

test("갤러리형은 마감을 생략할 수 있고 시작 미설정 시 제출을 열지 않는다", () => {
  assert.equal(getPhaseAccessInfo({ ...outing, submissionEndAt: null }, "submission", new Date("2027-01-01")).state, "open");
  assert.equal(getPhaseAccessInfo({ ...outing, submissionStartAt: null }, "submission").state, "unscheduled");
});

test("갤러리형은 검수, 투표, 결과 발표를 열지 않는다", () => {
  for (const phase of ["review", "voting", "results"] as const) {
    assert.equal(getPhaseAccessInfo(outing, phase, new Date("2026-10-18")).state, "unscheduled");
  }
});

test("경연형은 제출 마감 필드 대신 다음 단계 시작을 기준으로 진행한다", () => {
  const competition = { ...outing, mode: "competition" as const };
  assert.equal(getPhaseAccessInfo(competition, "submission", new Date("2026-10-02T00:00:00Z")).state, "ended");
  assert.equal(getPhaseAccessInfo(competition, "voting", new Date("2026-10-03T00:00:00Z")).state, "open");
  assert.equal(getPhaseAccessInfo(competition, "results", new Date("2026-10-18")).state, "open");
});

test("빈 갤러리는 샘플 사진 대신 빈 상태를 보여준다", () => {
  const html = renderToStaticMarkup(<PhotoGallery photos={[]} emptyMessage="아직 제출된 사진이 없습니다. 첫 사진을 올려 주세요." />);
  assert.match(html, /아직 제출된 사진이 없습니다/);
  assert.doesNotMatch(html, /<img/);
});

test("공용 갤러리는 큰 사진, 촬영자 이름, 썸네일과 이동 버튼을 표시한다", () => {
  const photo: GalleryPhoto = { id: "1", publicToken: "token", imageSrc: "/api/media/token", title: "홍길동의 출사 사진", photographerName: "홍길동", statement: "", accent: "", focalLabel: "" };
  const html = renderToStaticMarkup(<PhotoGallery photos={[photo]} />);
  assert.match(html, /홍길동/);
  assert.match(html, /srcSet="[^"]*\/api\/media\/token\?size=2560 2560w"/);
  assert.match(html, /src="\/api\/media\/token\?size=640" loading="lazy"/);
  assert.match(html, /object-contain/);
  assert.equal((html.match(/<img/g) ?? []).length, 2);
  assert.match(html, /사진 1 \/ 1/);
  assert.match(html, /disabled/);
});

// Results pages keep their previous behavior when no photos are available.
test("결과 화면은 빈 상태 안내를 지정하지 않으면 갤러리를 숨긴다", () => {
  assert.equal(renderToStaticMarkup(<PhotoGallery photos={[]} />), "");
});
