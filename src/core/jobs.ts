import fs from "node:fs/promises";
import path from "node:path";
import type { FileEntry, Kind } from "../types";
import { addMessage, createProject, createVersion, getProject, latestFiles, patchVersion } from "./db.ts";
import { generateAndBuild } from "./generate.ts";
import { editPrompt } from "./prompt.ts";

// 산출물을 /tmp 밖으로 옮긴다. 재부팅에도 남고, 6단계에서 S3 prefix로 대체된다.
const VERSIONS_DIR = process.env.VERSIONS_DIR ?? ".work/versions";

export function versionDistDir(versionId: string): string {
  return path.resolve(VERSIONS_DIR, versionId, "dist");
}

/** 프로젝트와 v1을 만들고 백그라운드 생성을 시작한다. 응답을 기다리지 않는다. */
export function startGeneration(prompt: string, kind: Kind = "landing") {
  const name = prompt.slice(0, 24).trim() || "새 프로젝트";
  const project = createProject(name, kind);
  const version = createVersion(project.id);
  addMessage(project.id, "user", prompt);
  run(project.id, version.id, prompt, kind);
  return { projectId: project.id, versionId: version.id };
}

/** 후속 수정 요청 → 직전 파일셋을 기준으로 다음 버전을 만든다 (설계 §2, 매 턴이 새 버전). */
export function startFollowUp(projectId: string, request: string) {
  const project = getProject(projectId);
  if (!project) throw new Error("없는 프로젝트");
  const previous = latestFiles(projectId);
  if (!previous) throw new Error("수정할 소스가 없다. 먼저 생성이 성공해야 한다");

  const version = createVersion(projectId);
  addMessage(projectId, "user", request);
  run(projectId, version.id, editPrompt(previous, request), project.kind, previous);
  return { projectId, versionId: version.id };
}

function run(
  projectId: string,
  versionId: string,
  prompt: string,
  kind: Kind,
  base: FileEntry[] = [],
): void {
  void generateAndBuild(prompt, kind, (stage) => patchVersion(versionId, { status: stage }), base)
    .then(async (result) => {
      const last = result.attempts.at(-1);
      // 절감 효과를 눈으로 본다: 수정 요청은 바뀐 파일만 오므로 출력 토큰이 줄어야 한다
      for (const a of result.attempts) {
        console.log(
          `[${versionId}] ${Math.round(a.llm.ms / 1000)}s out=${a.llm.usage.outputTokens ?? "?"} in=${a.llm.usage.inputTokens ?? "?"} build=${a.build.ok ? "ok" : "fail"}`,
        );
      }
      patchVersion(versionId, {
        attempts: result.attempts.length,
        summary: last?.llm.summary ?? null,
        // 실패해도 소스를 남긴다 — 다음 턴의 수정 기준이자 소스 보기 대상이다
        ...(last ? { files: last.llm.files } : {}),
      });

      if (result.ok && last?.build.distDir) {
        const dest = versionDistDir(versionId);
        await fs.rm(dest, { recursive: true, force: true });
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.cp(last.build.distDir, dest, { recursive: true });
        patchVersion(versionId, { distDir: dest, status: "ready" });
        addMessage(projectId, "assistant", last.llm.summary ?? "완료했습니다.", versionId);
      } else {
        // 실패해도 로그를 남긴다 (설계 §9)
        patchVersion(versionId, {
          errorLog: last?.build.log ?? "알 수 없는 실패",
          status: "failed",
        });
      }

      // 임시 작업 디렉터리는 스캐폴드 복사본이라 빌드마다 수 MB 쌓인다. dist 를 옮긴 뒤 지운다.
      for (const a of result.attempts) {
        if (a.build.workDir) await fs.rm(a.build.workDir, { recursive: true, force: true });
      }
    })
    .catch((err: unknown) => {
      // LLM 호출 자체가 실패한 경우 (키 누락, 타임아웃, HTTP 오류)
      patchVersion(versionId, {
        errorLog: err instanceof Error ? err.message : String(err),
        status: "failed",
      });
    });
}
