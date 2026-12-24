import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";

import { OutingNav } from "../src/components/outing-nav";
import { ResultsBoard } from "../src/components/results-board";
import { selectPastOutings } from "../src/lib/past-outings";
import type { ResultsView } from "../src/lib/types";

const competition = { id: "c", mode: "competition" as const, resolvedPhase: "results" as const, submissionStartAt: "2026-04-05T00:00:00Z" };
const gallery = { id: "g", mode: "gallery" as const, resolvedPhase: "submission" as const, submissionStartAt: "2026-10-19T00:00:00Z" };

test("지난 출사는 최근 순으로 보여주고 활성 출사는 뺀다", () => {
  const ids = (active: string | null) =>
    selectPastOutings([competition, gallery], active, new Set(["c", "g"]), new Set(["c"])).map((row) => row.id);
  assert.deepEqual(ids(null), ["g", "c"]);
  assert.deepEqual(ids("g"), ["c"]);
});

test("발표하지 않은 경연형과 공개된 사진이 없는 갤러리형은 보여주지 않는다", () => {
  assert.deepEqual(selectPastOutings([competition, gallery], null, new Set(["c"]), new Set()), []);
  assert.deepEqual(
    selectPastOutings([{ ...competition, resolvedPhase: "voting" as const }], null, new Set(["c"]), new Set(["c"])),
    [],
  );
});

test("출사 목록은 현재 화면을 표시하고 지난 출사가 없으면 숨긴다", () => {
  const active = { slug: "2026-2", title: "2026-2 정기출사" };
  const html = renderToStaticMarkup(
    <OutingNav links={{ active, past: [{ slug: "2026-1-정기출사", title: "2026-1 정기출사" }] }} currentSlug="2026-1-정기출사" />,
  );
  assert.match(html, /href="\/"/);
  assert.match(html, /aria-current="page"[^>]*href="\/outings\/2026-1-%EC/);
  assert.equal((html.match(/aria-current/g) ?? []).length, 1);
  assert.equal(renderToStaticMarkup(<OutingNav links={{ active, past: [] }} currentSlug="2026-2" />), "");
});

test("결과 화면은 갤러리로 학번을 넘기지 않는다", () => {
  const photo = {
    id: "1", publicToken: "t", imageSrc: "/api/media/t", title: "", statement: "", accent: "", focalLabel: "",
    photographerName: "홍길동", photographerStudentId: "20240001",
  };
  const view: ResultsView = {
    configured: true, published: true, currentPhase: "results", outing: null, phaseLabel: "",
    summary: { totalVoters: 0, totalPhotoSubmitters: 0 }, voters: [], photoSubmitters: [],
    photos: [photo], quizPhotos: [], quizQuestions: [], quizRanking: [], awards: [], issues: [],
  };
  const children = ResultsBoard({ view }).props.children as Array<{ props: { photos?: unknown[] } }>;
  const passed = children.find((child) => child.props.photos)!.props.photos!;
  assert.equal(passed.length, 1);
  assert.doesNotMatch(JSON.stringify(passed), /20240001/);
});
