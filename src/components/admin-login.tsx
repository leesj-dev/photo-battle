"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AdminLogin() {
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function login() {
    try {
      setIsSubmitting(true);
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

      window.location.assign("/admin");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "로그인에 실패했습니다.");
      setIsSubmitting(false);
    }
  }

  return (
    <form
      className="mx-auto grid max-w-lg gap-6 rounded-[34px] border border-white/10 bg-white/3 p-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (!isSubmitting && password) {
          void login();
        }
      }}
    >
      <div>
        <h2 className="text-3xl font-semibold text-white">ADMIN</h2>
      </div>
      <Input
        type="password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="관리자 비밀번호"
      />
      <Button
        type="submit"
        disabled={isSubmitting || !password}
      >
        {isSubmitting ? "확인 중..." : "로그인"}
      </Button>
      {message ? <p className="text-sm text-amber-200/72">{message}</p> : null}
    </form>
  );
}
