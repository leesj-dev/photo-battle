"use client";

import { useMemo, useState, useTransition } from "react";

import { getBrowserSupabase } from "@/lib/supabase/browser";
import type { SubmissionLookup } from "@/lib/types";

interface SubmissionFormProps {
  backendReady: boolean;
  currentPhase: string;
}

interface UploadDescriptor {
  name: string;
  type: string;
  path: string;
}

export function SubmissionForm({
  backendReady,
  currentPhase,
}: SubmissionFormProps) {
  const [studentId, setStudentId] = useState("");
  const [name, setName] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [existing, setExisting] = useState<SubmissionLookup | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const canSubmit = useMemo(
    () =>
      backendReady &&
      currentPhase === "submission" &&
      studentId.trim() &&
      name.trim() &&
      files.length > 0 &&
      files.length <= 5,
    [backendReady, currentPhase, files.length, name, studentId],
  );

  async function lookupSubmission() {
    setMessage(null);
    const response = await fetch(
      `/api/submissions/me?studentId=${encodeURIComponent(studentId)}&name=${encodeURIComponent(name)}`,
    );
    const data = (await response.json()) as SubmissionLookup & { error?: string };
    if (!response.ok) {
      setMessage(data.error ?? "제출 조회에 실패했습니다.");
      return;
    }
    setExisting(data);
  }

  function submitFiles() {
    startTransition(async () => {
      try {
        setMessage(null);
        const createResponse = await fetch("/api/submissions/create-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            name,
            files: files.map((file) => ({
              name: file.name,
              type: file.type,
            })),
          }),
        });
        const createData = (await createResponse.json()) as {
          error?: string;
          uploads: Array<{ path: string; token: string; bucket: string }>;
        };

        if (!createResponse.ok) {
          throw new Error(createData.error ?? "업로드 URL 생성에 실패했습니다.");
        }

        const supabase = getBrowserSupabase();
        const uploadedFiles: UploadDescriptor[] = [];

        for (const [index, upload] of createData.uploads.entries()) {
          const file = files[index];
          const { error } = await supabase.storage
            .from(upload.bucket)
            .uploadToSignedUrl(upload.path, upload.token, file, {
              contentType: file.type,
            });

          if (error) {
            throw error;
          }

          uploadedFiles.push({
            name: file.name,
            type: file.type,
            path: upload.path,
          });
        }

        const finalizeResponse = await fetch("/api/submissions/finalize", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId,
            name,
            uploadedFiles,
          }),
        });
        const finalizeData = (await finalizeResponse.json()) as {
          error?: string;
          submittedAt?: string;
        };

        if (!finalizeResponse.ok) {
          throw new Error(finalizeData.error ?? "제출 확정에 실패했습니다.");
        }

        setFiles([]);
        setMessage("제출이 완료되었습니다. 마감 전에는 같은 브라우저에서 취소 후 재제출할 수 있습니다.");
        await lookupSubmission();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "제출 중 오류가 발생했습니다.");
      }
    });
  }

  function cancelSubmission() {
    startTransition(async () => {
      try {
        const response = await fetch("/api/submissions/cancel", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ studentId, name }),
        });
        const data = (await response.json()) as { error?: string };
        if (!response.ok) {
          throw new Error(data.error ?? "제출 취소에 실패했습니다.");
        }

        setExisting(null);
        setMessage("기존 제출을 취소했습니다. 새 파일을 선택해 다시 제출할 수 있습니다.");
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "제출 취소에 실패했습니다.");
      }
    });
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <section className="space-y-5">
        <div className="space-y-3">
          <p className="eyebrow">Submission</p>
          <h2 className="section-title">원본 사진 최대 5장</h2>
          <p className="body-copy">
            학번과 이름을 입력한 뒤 원본 JPEG 또는 HEIC를 제출합니다. 기존 제출이 있으면 먼저 조회하고 취소한 뒤 새 묶음으로 다시 올립니다.
          </p>
        </div>
        <div className="grid gap-3 text-sm text-white/65">
          <p>1. 메타데이터가 보존된 원본 파일만 허용</p>
          <p>2. 제출 후에도 마감 전까지 전체 취소 후 재제출 가능</p>
          <p>3. 크롭 여부는 관리자 검수에서 별도로 확인</p>
        </div>
        {existing?.found ? (
          <div className="rounded-[26px] border border-amber-200/15 bg-amber-200/8 p-5 text-sm text-white/72">
            <p className="font-medium text-white">현재 브라우저에서 찾은 기존 제출</p>
            <p className="mt-2">
              상태: {existing.status} / 제출 시각: {existing.submittedAt}
            </p>
            <ul className="mt-3 grid gap-2">
              {existing.photos?.map((photo) => (
                <li key={photo.id} className="flex items-center justify-between gap-3">
                  <span>{photo.filename}</span>
                  <span className="text-white/46">{photo.reviewStatus}</span>
                </li>
              ))}
            </ul>
            <button type="button" className="cta-secondary mt-5" onClick={cancelSubmission} disabled={isPending}>
              기존 제출 취소
            </button>
          </div>
        ) : null}
      </section>

      <section className="rounded-[32px] border border-white/10 bg-white/[0.03] p-6 shadow-[0_30px_90px_rgba(0,0,0,0.32)] sm:p-8">
        <div className="grid gap-5">
          <label className="grid gap-2">
            <span className="text-sm text-white/62">학번</span>
            <input
              className="field"
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              placeholder="20241234"
            />
          </label>
          <label className="grid gap-2">
            <span className="text-sm text-white/62">이름</span>
            <input
              className="field"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="홍길동"
            />
          </label>
          <label className="grid gap-2">
            <span className="text-sm text-white/62">사진 파일</span>
            <input
              type="file"
              accept="image/jpeg,image/heic,image/heif"
              multiple
              className="field file:mr-4 file:rounded-full file:border-0 file:bg-[#efe2c7] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-black"
              onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, 5))}
            />
          </label>
          <div className="grid gap-2 text-sm text-white/56">
            {files.length === 0 ? (
              <p>선택된 파일이 없습니다.</p>
            ) : (
              files.map((file) => (
                <p key={`${file.name}-${file.size}`}>
                  {file.name} · {(file.size / 1024 / 1024).toFixed(1)}MB
                </p>
              ))
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="cta-secondary" onClick={lookupSubmission} disabled={isPending || !studentId || !name}>
              기존 제출 조회
            </button>
            <button type="button" className="cta-primary" onClick={submitFiles} disabled={isPending || !canSubmit}>
              {isPending ? "처리 중..." : "제출 확정"}
            </button>
          </div>
          {!backendReady ? (
            <p className="text-sm text-amber-200/74">
              `.env`와 Supabase/DB 구성이 끝나야 실제 업로드가 동작합니다.
            </p>
          ) : null}
          {currentPhase !== "submission" ? (
            <p className="text-sm text-amber-200/74">
              현재 phase에서는 새 제출이 비활성화됩니다.
            </p>
          ) : null}
          {message ? <p className="text-sm text-white/72">{message}</p> : null}
        </div>
      </section>
    </div>
  );
}
