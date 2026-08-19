import fs from "node:fs/promises";
import path from "node:path";
import type { Kind } from "../types";
import { addMessage, createProject, createVersion, patchVersion } from "./db.ts";
import { generateAndBuild } from "./generate.ts";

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

function run(projectId: string, versionId: string, prompt: string, kind: Kind): void {
  void generateAndBuild(prompt, kind, (stage) => patchVersion(versionId, { status: stage }))
    .then(async (result) => {
      const last = result.attempts.at(-1);
      patchVersion(versionId, {
        attempts: result.attempts.length,
        summary: last?.llm.summary ?? null,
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
    })
    .catch((err: unknown) => {
      // LLM 호출 자체가 실패한 경우 (키 누락, 타임아웃, HTTP 오류)
      patchVersion(versionId, {
        errorLog: err instanceof Error ? err.message : String(err),
        status: "failed",
      });
    });
}
