"use client";

import { useEffect, useState } from "react";
import { ProjectRail } from "@/components/ProjectRail";
import { Spinner } from "@/components/Spinner";
import { EXAMPLES, GENERATED } from "@/core/build/fixtures";
import {
  ERROR_LOG,
  LIFECYCLE_MS,
  PRESETS,
  STATUS_LABEL,
  fileSet,
  longMessages,
  makeMessage,
  shortMessages,
} from "@/mocks/fixtures";
import { buildEmailHTML, buildLandingHTML } from "@/mocks/preview";
import type { Kind, Message, Status, Version } from "@/types";

const STATIC_STATUS: Record<string, Status> = {
  generating: "generating",
  building: "building",
  uploading: "uploading",
  ready: "ready",
  failed: "failed",
};

const PROGRESS: Status[] = ["generating", "building", "uploading"];

function makeVersion(projectId: string, n: number, status: Status): Version {
  return {
    id: `v-${n}`,
    projectId,
    n,
    status,
    storagePrefix: status === "ready" ? `projects/demo/v${n}` : null,
    summary: status === "ready" ? "요청을 반영했습니다." : null,
    errorLog: status === "failed" ? ERROR_LOG : null,
    createdAt: new Date(0).toISOString(),
  };
}

export function ProjectScreen({
  projectId,
  scenario,
}: {
  projectId: string;
  scenario?: string;
}) {
  const kind: Kind = scenario === "email" ? "email" : "landing";
  const n = scenario === "long-history" ? 12 : 1;
  // 산출물이 있는 프로젝트는 가짜 진행 재생을 하지 않는다. 진행 표시는 ?mock=lifecycle로 따로 본다.
  // UI에서 생성한 버전은 id가 v- 로 시작한다. 이 경우 서버를 폴링한다.
  const isJob = !scenario && /^v-/.test(projectId);
  const hasRealOutput = Boolean(EXAMPLES[projectId]) || projectId === GENERATED.id || isJob;
  const isLive = scenario === "lifecycle" || (!scenario && !hasRealOutput);
  // URL의 프로젝트 id가 실제 산출물을 가진 프로젝트면 그걸 띄운다.
  // 목 시나리오(?mock=)가 붙은 경우에만 가짜 미리보기로 떨어진다.
  const realExample = !scenario && hasRealOutput ? projectId : null;
  const projectName =
    EXAMPLES[projectId]?.name ??
    (projectId === GENERATED.id ? GENERATED.name : isJob ? "새 생성" : "데모 프로젝트");
  const status0: Status = STATIC_STATUS[scenario ?? ""] ?? (isLive ? "generating" : "ready");

  const project = { id: projectId, name: projectName, kind, presetId: PRESETS[0].id };

  const [versions, setVersions] = useState<Version[]>(() =>
    isJob
      ? [{ ...makeVersion(projectId, 1, "generating"), id: projectId }]
      : [makeVersion(projectId, n, status0)],
  );
  const [activeVersionId, setActiveVersionId] = useState(isJob ? projectId : `v-${n}`);
  const [messages, setMessages] = useState<Message[]>(() => {
    if (isJob) return [];
    if (scenario === "empty-history") return [];
    if (scenario === "long-history") return longMessages();
    if (isLive) return [makeMessage("user", "SaaS 랜딩페이지 만들어줘")];
    return shortMessages(n);
  });
  const [live, setLive] = useState<{ id: string; n: number } | null>(
    isLive ? { id: `v-${n}`, n } : null,
  );

  const [followUp, setFollowUp] = useState("");
  const [sourceOpen, setSourceOpen] = useState(
    scenario === "source5" || scenario === "source50",
  );
  const [previewWidth, setPreviewWidth] = useState<"desktop" | "mobile">("desktop");
  const [shareCopied, setShareCopied] = useState(false);
  const [zipToasting, setZipToasting] = useState(false);

  const files = fileSet(scenario === "source50" ? 50 : 5);
  const [selectedPath, setSelectedPath] = useState(files[0].path);
  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const current = versions.find((v) => v.id === activeVersionId) ?? versions[versions.length - 1];
  const status = current.status;

  function patch(id: string, next: Partial<Version>) {
    setVersions((prev) => prev.map((v) => (v.id === id ? { ...v, ...next } : v)));
  }

  // 실제 구현에서는 GET /api/versions/{id} 1초 폴링이 이 자리에 들어간다.
  useEffect(() => {
    if (!live) return;
    const timers = [
      setTimeout(() => patch(live.id, { status: "building" }), LIFECYCLE_MS.building),
      setTimeout(() => patch(live.id, { status: "uploading" }), LIFECYCLE_MS.uploading),
      setTimeout(() => {
        patch(live.id, {
          status: "ready",
          storagePrefix: `projects/demo/v${live.n}`,
          summary: "요청을 반영했습니다.",
          errorLog: null,
        });
        setMessages((prev) => [
          ...prev,
          makeMessage("assistant", `요청을 반영했습니다. 미리보기를 확인해주세요. (v${live.n})`, live.id),
        ]);
        setLive(null);
      }, LIFECYCLE_MS.done),
    ];
    return () => timers.forEach(clearTimeout);
  }, [live]);

  // 실제 생성 작업 폴링 (핸드오프 §4). ready/failed 에서 멈춘다.
  // ponytail: setInterval 로 직접 돈다 — TanStack Query 로 바꿀 자리다.
  useEffect(() => {
    if (!isJob) return;
    let stopped = false;

    const tick = async () => {
      const res = await fetch(`/api/versions/${projectId}`, { cache: "no-store" });
      if (!res.ok || stopped) return;
      const data = await res.json();
      if (stopped) return;

      patch(projectId, {
        status: data.status,
        summary: data.summary,
        errorLog: data.errorLog,
      });
      setMessages((prev) => {
        const next: Message[] = [];
        if (data.prompt) next.push(makeMessage("user", data.prompt));
        if (data.summary) next.push(makeMessage("assistant", data.summary));
        return next.length === prev.length ? prev : next;
      });

      if (data.status === "ready" || data.status === "failed") {
        stopped = true;
        clearInterval(timer);
      }
    };

    const timer = setInterval(() => void tick(), 1000);
    void tick();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [isJob, projectId]);

  function sendFollowUp() {
    const text = followUp.trim();
    if (!text) return;
    const next = versions.length + 1;
    const version = makeVersion(projectId, next, "generating");
    setVersions((prev) => [...prev, version]);
    setActiveVersionId(version.id);
    setMessages((prev) => [...prev, makeMessage("user", text)]);
    setFollowUp("");
    setSourceOpen(false);
    setLive({ id: version.id, n: next });
  }

  function retry() {
    patch(current.id, { status: "generating", errorLog: null });
    setLive({ id: current.id, n: current.n });
  }

  function toast(set: (v: boolean) => void) {
    set(true);
    setTimeout(() => set(false), 1500);
  }

  const previewSrcDoc =
    kind === "email" ? buildEmailHTML(project.name, current.n) : buildLandingHTML(project.name, current.n);

  return (
    <>
      <header className="flex h-[60px] flex-none items-center justify-between border-b border-line px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-[15px] font-semibold text-accent">HTML MAKER</span>
          <span className="text-[15px] text-line-soft">/</span>
          <span className="max-w-[260px] truncate text-[15px] text-fg">{project.name}</span>
          <span className="rounded border border-line bg-panel px-2 py-[3px] text-xs text-muted">
            {kind === "email" ? "이메일" : "랜딩페이지"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={activeVersionId}
            onChange={(e) => {
              setActiveVersionId(e.target.value);
              setSourceOpen(false);
            }}
            className="rounded-md border border-line bg-panel px-2 py-1.5 text-xs text-label"
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                v{v.n} · {STATUS_LABEL[v.status]}
              </option>
            ))}
          </select>
          <button onClick={() => toast(setShareCopied)} className={TOP_BTN}>
            {shareCopied ? "복사됨" : "공유 링크 복사"}
          </button>
          <button
            onClick={() => toast(setZipToasting)}
            disabled={status !== "ready"}
            className={`${TOP_BTN} disabled:opacity-50`}
          >
            {zipToasting ? "다운로드 시작(모킹)" : "zip 다운로드"}
          </button>
          <button
            onClick={() => setSourceOpen((v) => !v)}
            className={`rounded-md border px-3 py-2 text-[13px] ${
              sourceOpen ? "border-accent bg-accent text-ink" : "border-line bg-panel text-label"
            }`}
          >
            소스 보기
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <ProjectRail
          activeId={projectId}
          extra={isJob ? { id: projectId, name: "새 생성", note: "LLM 생성" } : null}
        />

        {/* 좌: 대화 이력 */}
        <aside className="flex w-[340px] min-h-0 flex-none flex-col border-r border-line">
          <div className="flex flex-1 flex-col gap-2.5 overflow-y-auto p-4">
            {messages.length === 0 && (
              <div className="pt-6 text-center text-[13px] leading-relaxed text-muted">
                아직 대화가 없습니다.
                <br />
                아래에서 요청을 시작해보세요.
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-wrap rounded-[10px] px-3 py-2 text-[13px] leading-relaxed ${
                    m.role === "user"
                      ? "bg-accent text-ink"
                      : "border border-line bg-panel text-fg"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-none gap-2 border-t border-line p-3">
            <textarea
              value={followUp}
              onChange={(e) => setFollowUp(e.target.value)}
              rows={2}
              placeholder="수정 요청을 입력하세요"
              className="flex-1 resize-none rounded-md border border-line bg-panel px-2.5 py-2 text-[13px] text-fg"
            />
            <button
              onClick={sendFollowUp}
              className="self-end rounded-md bg-accent px-3.5 py-2 text-[13px] text-ink"
            >
              전송
            </button>
          </div>
        </aside>

        {/* 우: 미리보기 / 소스 / 진행 / 실패 */}
        <section className="relative flex min-w-0 flex-1 flex-col">
          {sourceOpen ? (
            <>
              <div className="flex h-10 flex-none items-center justify-between border-b border-line px-3.5">
                <span className="text-xs text-muted">
                  소스 보기 · 읽기 전용 · 파일 {files.length}개
                </span>
                <button onClick={() => setSourceOpen(false)} className="text-base leading-none text-muted">
                  ×
                </button>
              </div>
              <div className="flex min-h-0 flex-1">
                <div className="w-[220px] flex-none overflow-y-auto border-r border-line py-2">
                  {files.map((f) => (
                    <div
                      key={f.path}
                      onClick={() => setSelectedPath(f.path)}
                      className={`cursor-pointer truncate px-3 py-1.5 font-mono text-xs ${
                        f.path === selectedFile.path
                          ? "bg-selected text-accent"
                          : "text-muted"
                      }`}
                    >
                      {f.path}
                    </div>
                  ))}
                </div>
                <pre className="m-0 flex-1 overflow-auto p-4 font-mono text-[12.5px] leading-relaxed text-label">
                  {selectedFile.content}
                </pre>
              </div>
            </>
          ) : PROGRESS.includes(status) ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-5">
              <Spinner size={28} className="text-accent" />
              <div className="text-sm text-fg">{STATUS_LABEL[status]}</div>
              <div className="flex gap-2">
                {PROGRESS.map((step, i) => (
                  <span
                    key={step}
                    className={`size-2 rounded-full ${
                      PROGRESS.indexOf(status) >= i ? "bg-accent" : "bg-line"
                    }`}
                  />
                ))}
              </div>
            </div>
          ) : status === "failed" ? (
            <div className="flex min-h-0 flex-1 flex-col p-6">
              <div className="mb-2.5 text-sm font-semibold text-danger">빌드 실패</div>
              <pre className="m-0 flex-1 overflow-auto rounded-lg border border-line bg-panel p-3.5 font-mono text-[12.5px] leading-relaxed text-danger-soft">
                {current.errorLog}
              </pre>
              <button
                onClick={retry}
                className="mt-3.5 self-start rounded-md bg-accent px-4 py-2.5 text-[13px] text-ink"
              >
                다시 시도
              </button>
            </div>
          ) : (
            <>
              {kind === "email" && (
                <div className="flex flex-none gap-1.5 border-b border-line px-3.5 py-2.5">
                  {(["desktop", "mobile"] as const).map((w) => (
                    <button
                      key={w}
                      onClick={() => setPreviewWidth(w)}
                      className={`rounded-[5px] border px-2.5 py-[5px] text-xs ${
                        previewWidth === w
                          ? "border-accent bg-accent text-ink"
                          : "border-line bg-panel text-muted"
                      }`}
                    >
                      {w === "desktop" ? "데스크톱" : "모바일"}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex min-h-0 flex-1 items-stretch justify-center bg-stage">
                <iframe
                  title="미리보기"
                  {...(realExample
                    ? { src: `/api/preview/${realExample}/index.html` }
                    : { srcDoc: previewSrcDoc })}
                  className={`h-full border-none bg-white ${
                    kind === "email" && previewWidth === "mobile" ? "w-[375px]" : "w-full"
                  }`}
                />
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}

const TOP_BTN =
  "rounded-md border border-line bg-panel px-3 py-2 text-[13px] text-label";
