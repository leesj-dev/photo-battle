"use client";

import { useState, useTransition } from "react";

export function AdminLogin() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  return (
    <section className="mx-auto grid max-w-lg gap-6 rounded-[34px] border border-white/10 bg-white/[0.03] p-8">
      <div>
        <p className="eyebrow">Admin</p>
        <h2 className="mt-4 text-3xl font-semibold text-white">운영자 로그인</h2>
        <p className="mt-3 text-sm leading-6 text-white/62">
          이 화면은 공유 관리자 비밀번호를 사용하는 단일 운영 공간입니다.
        </p>
      </div>
      <input
        type="password"
        className="field"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="관리자 비밀번호"
      />
      <button
        type="button"
        className="cta-primary"
        disabled={isPending || !password}
        onClick={() =>
          startTransition(async () => {
            try {
              setMessage(null);
              const response = await fetch("/api/admin/login", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ password }),
              });
              const data = (await response.json()) as { error?: string };
              if (!response.ok) {
                throw new Error(data.error ?? "로그인에 실패했습니다.");
              }
              window.location.reload();
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "로그인에 실패했습니다.");
            }
          })
        }
      >
        {isPending ? "확인 중..." : "로그인"}
      </button>
      {message ? <p className="text-sm text-amber-200/72">{message}</p> : null}
    </section>
  );
}
