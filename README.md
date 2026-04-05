# PHOTO BATTLE

사진 동아리 출사 후 이벤트용 사이트입니다.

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

## Important Notes

- 업로드는 브라우저가 Cloudflare R2 presigned URL로 직접 수행합니다.
- `R2_ENDPOINT`를 지정할 경우 `https://...` 전체 origin만 넣어야 하며 path를 포함하면 안 됩니다.
- 업로드 버킷은 앱 origin에 대해 `PUT` 요청을 허용하도록 R2 CORS 설정이 필요합니다.
- 공개본은 `/api/media/[publicToken]`로만 노출됩니다.
- JPEG 제출본은 메타데이터 세그먼트 제거 방식으로 익명화합니다.
- HEIC 제출본은 공개 단계에서 고화질 JPEG로 변환합니다.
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
```

## Current Admin APIs

- `POST /api/admin/login`
- `POST /api/admin/settings`
- `POST /api/admin/review/photo`
- `POST /api/admin/quiz/select`
- `POST /api/admin/results/prepare`
- `POST /api/admin/results/publish`

## Verification

- `npm run lint`
- `npm run build`
