"use client";

import { useId, useMemo, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getIdentityError,
  normalizeStudentIdInput,
} from "@/lib/identity-validation";
import type { SubmissionLookup } from "@/lib/types";

interface SubmissionFormProps {
  backendReady: boolean;
  currentPhase: string;
  isOpen: boolean;
  accessDescription?: string | null;
}

interface UploadDescriptor {
  name: string;
  type: string;
  path: string;
}

export function SubmissionForm({
  backendReady,
  currentPhase,
  isOpen,
  accessDescription,
}: SubmissionFormProps) {
  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [studentId, setStudentId] = useState("");
  const [name, setName] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [existing, setExisting] = useState<SubmissionLookup | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const strictIdentityError = useMemo(
    () => getIdentityError(studentId, name),
    [name, studentId],
  );
  const identityError = studentId || name ? strictIdentityError : null;
  const hasValidIdentity = strictIdentityError === null;

  const canSubmit = useMemo(
    () =>
      backendReady &&
      isOpen &&
      currentPhase === "submission" &&
      hasValidIdentity &&
      files.length > 0 &&
      files.length <= 5,
    [backendReady, currentPhase, files.length, hasValidIdentity, isOpen],
  );

  function clearSelectedFiles() {
    setFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    setFiles(Array.from(event.target.files ?? []).slice(0, 5));
  }

  async function lookupSubmission() {
    if (!hasValidIdentity) {
      setMessage(strictIdentityError);
      return;
    }

    setMessage(null);
    const response = await fetch(
      `/api/submissions/me?studentId=${encodeURIComponent(studentId)}&name=${encodeURIComponent(name)}`,
    );
    const data = (await response.json()) as SubmissionLookup & { error?: string };
    if (!response.ok) {
      setMessage(data.error ?? "제출 조회에 실패했습니다.");
      return;
    }
    setExisting(data.found ? data : null);
    setMessage(
      data.found
        ? null
        : "현재 브라우저에서 찾은 기존 제출이 없습니다. 제출 직후 발급된 브라우저 정보가 있어야 조회할 수 있습니다.",
    );
  }

  function submitFiles() {
    if (!hasValidIdentity) {
      setMessage(strictIdentityError);
      return;
    }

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
          uploads: Array<{
            path: string;
            url: string;
            headers: Record<string, string>;
          }>;
        };

        if (!createResponse.ok) {
          throw new Error(createData.error ?? "업로드 URL 생성에 실패했습니다.");
        }

        const uploadedFiles: UploadDescriptor[] = [];

        for (const [index, upload] of createData.uploads.entries()) {
          const file = files[index];
          let uploadResponse: Response;
          try {
            uploadResponse = await fetch(upload.url, {
              method: "PUT",
              headers: upload.headers,
              body: file,
            });
          } catch {
            const uploadOrigin = (() => {
              try {
                return new URL(upload.url).origin;
              } catch {
                return "업로드 저장소";
              }
            })();

            throw new Error(
              `${index + 1}번째 파일 업로드 연결에 실패했습니다. ${uploadOrigin} 업로드 주소와 배포 환경의 R2_ENDPOINT 설정을 확인해 주세요.`,
            );
          }

          if (!uploadResponse.ok) {
            throw new Error(
              `파일 업로드에 실패했습니다. (${uploadResponse.status})`,
            );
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

        clearSelectedFiles();
        setMessage("제출이 완료되었습니다. 마감 전에는 같은 브라우저에서 취소 후 재제출할 수 있습니다.");
        await lookupSubmission();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "제출 중 오류가 발생했습니다.");
      }
    });
  }

  function cancelSubmission() {
    if (!hasValidIdentity) {
      setMessage(strictIdentityError);
      return;
    }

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
    <div className="max-w-xl">
      <section className="space-y-5">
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
            <Button
              type="button"
              variant="secondary"
              className="mt-5"
              onClick={cancelSubmission}
              disabled={isPending || !hasValidIdentity}
            >
              기존 제출 취소
            </Button>
          </div>
        ) : null}
      </section>

      <section className="rounded-4xl border border-white/10 bg-white/3 p-6 shadow-[0_30px_90px_rgba(0,0,0,0.32)] sm:p-8">
        <div className="grid gap-5">
          <label className="grid gap-2">
            <span className="text-sm text-white/62">학번</span>
            <Input
              value={studentId}
              onChange={(event) =>
                setStudentId(normalizeStudentIdInput(event.target.value))
              }
              placeholder="20241234"
              inputMode="numeric"
              maxLength={8}
            />
          </label>
          <label className="grid gap-2">
            <span className="text-sm text-white/62">이름</span>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="홍길동"
            />
          </label>
          {identityError ? (
            <p className="text-sm text-amber-200/74">{identityError}</p>
          ) : null}
          <div className="grid gap-2">
            <span className="text-sm text-white/62">사진 파일</span>
            <input
              ref={fileInputRef}
              id={fileInputId}
              type="file"
              accept="image/jpeg,image/heic,image/heif"
              multiple
              className="sr-only"
              onChange={handleFileChange}
            />
            <label
              htmlFor={fileInputId}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[1.2rem] border border-white/10 bg-white/4 px-3 py-3 text-sm text-white transition-colors hover:bg-white/6"
            >
              <span className="inline-flex h-10 shrink-0 items-center rounded-full bg-[var(--accent)] px-5 text-sm font-semibold text-black">
                파일 선택
              </span>
              <span className="truncate text-white/58">
                {files.length === 0
                  ? "JPEG, HEIC, HEIF 파일 최대 5장"
                  : `${files.length}개 파일 선택됨`}
              </span>
            </label>
          </div>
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
            <Button
              type="button"
              variant="secondary"
              onClick={lookupSubmission}
              disabled={isPending || !hasValidIdentity}
            >
              기존 제출 조회
            </Button>
            <Button type="button" onClick={submitFiles} disabled={isPending || !canSubmit}>
              {isPending ? "처리 중..." : "제출"}
            </Button>
          </div>
          {!backendReady ? (
            <p className="text-sm text-amber-200/74">
              `.env`와 Supabase/DB 구성이 끝나야 실제 업로드가 동작합니다.
            </p>
          ) : null}
          {!isOpen ? (
            <p className="text-sm text-amber-200/74">
              {accessDescription ?? "지금은 사진 제출 기간이 아닙니다."}
            </p>
          ) : null}
          {message ? <p className="text-sm text-white/72">{message}</p> : null}
        </div>
      </section>
    </div>
  );
}
