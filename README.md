# PHOTO BATTLE

사진 동아리 출사 후 이벤트용 사이트입니다.

- 출사별 운영 방식: **경연형**(제출 → 검수 → 투표·퀴즈 → 결과) / **갤러리형**(사진 제출 + 갤러리)
- 갤러리형은 제출 직후 사진과 이름이 공개되고, 제출 마감 후에는 제출 양식 없이 갤러리만 보입니다. 학번은 공개하지 않습니다.
- 활성 출사를 바꿔도 지난 출사는 화면 위쪽 목록에서 계속 볼 수 있습니다. 갤러리형은 공개된 사진이 있을 때, 경연형은 결과를 발표했을 때만 목록에 나옵니다.
- `Phase 1` 사진 제출: 학번/이름 + 원본 JPEG/HEIC 최대 5장 제출
- `Phase 2` 관리자 검수: 승인 여부, 크롭 여부, 퀴즈 후보 선정
- `Phase 3` 투표 & 화각 퀴즈: 익명 공개본 Carousel + 화각 추정
- `Phase 4` 결과 발표: 중복 당첨 방지 규칙 반영 후 수상자 공개
- 여러 출사를 반복 운영할 수 있도록 `출사 항목 + phase 기간`을 관리자 페이지에서 관리

## Stack

- `Next.js 16` App Router
- `TypeScript`
- `Tailwind CSS v4`
- `motion/react`
- `Postgres + Cloudflare R2`
- `Drizzle ORM`

## Local Setup

1. 의존성 설치

```bash
npm install
```

2. 환경 변수 복사

```bash
cp .env.example .env.local
```

3. `.env.local` 채우기

```bash
DATABASE_URL=
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
# Optional override. Defaults to https://<R2_ACCOUNT_ID>.r2.cloudflarestorage.com
# R2_ENDPOINT=
R2_UPLOAD_BUCKET=photo-originals
R2_PUBLIC_BUCKET=photo-public
ADMIN_PASSWORD=
APP_SECRET=
```

4. DB 스키마 반영

```bash
npm run db:push
```

5. 개발 서버 실행

```bash
npm run dev
```

## 갤러리형 출사 설정

기존 DB에는 배포 전에 `migrations/20261018_outing_mode.sql`을 한 번 적용해야 합니다.
기존 출사는 기본값인 `competition`(경연형)을 유지합니다. 새 DB는 `npm run db:push`로 스키마를 반영할 수 있습니다.

관리자 페이지에서 `새 출사 만들기`를 선택하고 이름에 `2026-2 정기출사`, 운영 방식에 `갤러리형`을 지정합니다.
제출 시작과 선택 사항인 제출 마감을 설정하고 저장하면 활성 출사로 적용됩니다.
갤러리형에서는 검수·투표·결과 일정을 사용하지 않습니다. 사진은 제출한 즉시 공개되며, 관리자에서 반려하면 갤러리에서 숨겨집니다.
운영 방식을 변경해도 기존 사진의 검수 상태는 유지됩니다. 경연형에서 갤러리형으로 바꾼 경우, 기존 대기 사진은 승인해야 공개됩니다.

## Important Notes

- 업로드는 브라우저가 Cloudflare R2 presigned URL로 직접 수행합니다.
- `R2_ENDPOINT`를 지정할 경우 `https://...` 전체 origin만 넣어야 하며 path를 포함하면 안 됩니다.
- 업로드 버킷은 앱 origin에 대해 `PUT` 요청을 허용하도록 R2 CORS 설정이 필요합니다.
- 서버는 DB와 같은 서울(`icn1`)에서 실행합니다. DB 지역을 옮기면 `vercel.json`의 `regions`도 함께 바꿉니다.
- 공개본은 `/api/media/[publicToken]`로만 노출됩니다.
- 제출할 때 긴 변 640, 1280, 2560px의 AVIF 축소본을 만들어 업로드 버킷의 `previews/`에 둡니다. 메타데이터는 옮기지 않습니다. 원본은 그대로 보관합니다.
- HEIC는 `libheif-js`(LGPL-3.0, WASM)로 디코딩합니다. 1억 화소를 넘는 HEIC는 받지 않습니다.
- 관리자 화면도 축소본을 보여 주며, 원본은 `원본 보기`로 엽니다.
- 갤러리형 사진은 브라우저에 5분 동안 캐시됩니다. 취소하거나 반려한 사진이 이미 본 사람에게 그 시간만큼 남을 수 있습니다.
- 축소본이 없는 예전 사진은 기존 JPEG 공개본(관리자 화면에서는 원본)을 보여 줍니다. `npm run images:backfill`을 한 번 실행하면 `.env.local`에 적힌 DB와 R2의 사진에 축소본을 만듭니다.
- 퀴즈 입력은 `mm` 또는 `24mm = 1.00x` 기준 배율로 할 수 있습니다.
- 배율 입력은 `0.1x` 단위 steppers로 받고, mm 입력 시 배율은 `0.01x` 반올림으로 동기화됩니다.
- 관리자 페이지에서 활성 출사를 선택하고 각 출사의 `submission/review/voting/results` 기간을 지정하면, 공개 페이지 phase가 현재 시각 기준으로 자동 반영됩니다.

## Scripts

```bash
npm run dev
npm run lint
npm run build
npm run db:generate
npm run db:push
npm run images:backfill
```

## Current Admin APIs

- `POST /api/admin/login`
- `POST /api/admin/settings`
- `POST /api/admin/review/photo`
- `POST /api/admin/quiz/select`
- `POST /api/admin/results/prepare`
- `POST /api/admin/results/publish`

## Verification

- `npm run test`
- `npm run lint`
- `npm run build`
