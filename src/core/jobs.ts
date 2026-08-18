import type { FileEntry, Kind, Status } from "../types";
import { generateAndBuild } from "./generate.ts";

export type Job = {
  id: string;
  prompt: string;
  kind: Kind;
  status: Status;
  summary: string | null;
  errorLog: string | null;
  distDir: string | null;
  files: FileEntry[];
  attempts: number;
  createdAt: string;
};

// ponytail: 프로세스 메모리. 재시작하면 사라진다 — 3단계에서 SQLite versions 테이블로 대체된다.
const jobs = new Map<string, Job>();

export function getJob(id: string): Job | undefined {
  return jobs.get(id);
}

export function createJob(prompt: string, kind: Kind = "landing"): Job {
  const job: Job = {
    id: `v-${crypto.randomUUID().slice(0, 8)}`,
    prompt,
    kind,
    status: "generating",
    summary: null,
    errorLog: null,
    distDir: null,
    files: [],
    attempts: 0,
    createdAt: new Date().toISOString(),
  };
  jobs.set(job.id, job);
  return job;
}

/**
 * 응답을 기다리지 않고 백그라운드로 돌린다. 클라이언트는 GET /api/versions/{id} 를 폴링한다.
 * 업로드 단계는 S3가 붙는 3단계에서 생긴다 — 지금은 generating → building → ready/failed.
 */
export function runJob(job: Job): void {
  void generateAndBuild(job.prompt, job.kind, (stage) => {
    job.status = stage;
  })
    .then((result) => {
      const last = result.attempts.at(-1);
      job.attempts = result.attempts.length;
      job.files = last?.llm.files ?? [];
      job.summary = last?.llm.summary ?? null;

      if (result.ok && last?.build.distDir) {
        job.distDir = last.build.distDir;
        job.status = "ready";
      } else {
        job.errorLog = last?.build.log ?? "알 수 없는 실패";
        job.status = "failed";
      }
    })
    .catch((err: unknown) => {
      // LLM 호출 자체가 실패한 경우 (키 누락, 타임아웃, HTTP 오류)
      job.errorLog = err instanceof Error ? err.message : String(err);
      job.status = "failed";
    });
}
