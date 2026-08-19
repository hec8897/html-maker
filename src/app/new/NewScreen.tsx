"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Spinner } from "@/components/Spinner";
import { PRESETS } from "@/mocks/fixtures";
import type { Kind } from "@/types";

const ATTACHMENT_POOL = ["logo.png", "brand-guide.pdf", "hero-photo.jpg", "icon-set.svg"];

export function NewScreen({ scenario }: { scenario?: string }) {
  const router = useRouter();
  const presets = scenario === "no-presets" ? [] : PRESETS;

  const [kind, setKind] = useState<Kind>("landing");
  const [presetId, setPresetId] = useState(presets[0]?.id ?? "");
  const [prompt, setPrompt] = useState("");
  const [touched, setTouched] = useState(scenario === "invalid");
  const [submitting, setSubmitting] = useState(scenario === "submitting");
  const [attachments, setAttachments] = useState<{ id: string; name: string }[]>([]);

  const promptError = touched && prompt.trim() === "";

  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (submitting) return;
    if (prompt.trim() === "") {
      setTouched(true);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: prompt.trim(), kind }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
      router.push(`/p/${body.projectId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-1 justify-center overflow-auto px-6 py-14">
      <div className="w-full max-w-[600px]">
        <div className="mb-2 text-[13px] font-semibold tracking-[0.02em] text-accent">HTML MAKER</div>
        <h1 className="mb-2 text-[26px] text-heading">새 프로젝트</h1>
        <p className="mb-8 text-sm leading-relaxed text-muted">
          자연어로 요청하면 랜딩페이지 또는 이메일 HTML을 만들어 드립니다.
        </p>

        <Field label="종류">
          <div className="flex gap-2">
            {(["landing", "email"] as const).map((k) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={`flex-1 rounded-md border p-2.5 text-[13px] ${
                  kind === k
                    ? "border-accent bg-accent/12 text-accent"
                    : "border-line bg-panel text-label"
                }`}
              >
                {k === "landing" ? "랜딩페이지" : "이메일"}
              </button>
            ))}
          </div>
        </Field>

        <Field label="디자인 프리셋">
          {presets.length === 0 ? (
            <div className="rounded-md border border-dashed border-line-soft bg-panel px-4 py-3.5 text-[13px] text-muted">
              등록된 프리셋이 없습니다. 프리셋을 먼저 등록해주세요.
              <span className="ml-1.5 cursor-not-allowed text-accent opacity-60">프리셋 관리로 이동</span>
            </div>
          ) : (
            <select
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              className="w-full rounded-md border border-line bg-panel px-3 py-2.5 text-sm text-fg"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field label="요청사항">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={6}
            placeholder="예: 헤드라인은 강하게, CTA 버튼은 우측 상단에 추가해줘"
            className={`w-full resize-y rounded-md border bg-panel px-3 py-2.5 text-sm leading-relaxed text-fg ${
              promptError ? "border-danger" : "border-line"
            }`}
          />
          {promptError && (
            <div className="mt-1.5 text-xs text-danger">요청사항을 입력해주세요.</div>
          )}
        </Field>

        <Field label="참고 에셋" className="mb-8">
          <div className="flex flex-wrap items-center gap-2">
            {attachments.map((a) => (
              <div
                key={a.id}
                className="flex items-center gap-1.5 rounded-2xl border border-line bg-panel px-2.5 py-[5px] text-xs text-label"
              >
                <span>{a.name}</span>
                <button
                  onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== a.id))}
                  className="leading-none text-muted"
                  aria-label={`${a.name} 제거`}
                >
                  ×
                </button>
              </div>
            ))}
            <button
              onClick={() =>
                setAttachments((prev) => [
                  ...prev,
                  {
                    id: `a-${prev.length + 1}`,
                    name: ATTACHMENT_POOL[prev.length % ATTACHMENT_POOL.length],
                  },
                ])
              }
              className="rounded-2xl border border-dashed border-line-soft bg-panel px-3 py-[5px] text-xs text-muted"
            >
              + 파일 첨부
            </button>
          </div>
        </Field>

        <button
          onClick={submit}
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-accent p-3 text-sm font-semibold text-ink disabled:cursor-default disabled:opacity-70"
        >
          {submitting && <Spinner size={14} className="text-ink" />}
          {submitting ? "생성 중..." : "생성하기"}
        </button>

        {error && (
          <div className="mt-3 rounded-md border border-danger/40 bg-panel px-3 py-2.5 text-xs text-danger-soft">
            생성 요청 실패: {error}
          </div>
        )}
      </div>
    </div>
  );
}

function Field({
  label,
  children,
  className = "mb-6",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="mb-2 text-[13px] font-medium text-label">{label}</div>
      {children}
    </div>
  );
}
