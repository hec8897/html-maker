import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { FileEntry } from "../../types";

const exec = promisify(execFile);

const SCAFFOLD = path.resolve(process.cwd(), "templates/landing");
const BUILD_TIMEOUT_MS = 90_000;

export type BuildResult = {
  ok: boolean;
  /** 빌드 성공 시 dist 경로 */
  distDir: string | null;
  /** 실패 시 사용자에게 보여줄 로그 (설계 §9) */
  log: string;
  workDir: string;
  ms: { prepare: number; build: number; total: number };
};

/**
 * 생성된 파일셋을 브라우저가 읽을 수 있는 정적 산출물로 변환한다.
 * 스캐폴드를 복사하고 node_modules는 심볼릭 링크로 공유한다 — 설치를 건너뛰는 것이 이 방식의 요점이다.
 */
export async function buildLanding(files: FileEntry[]): Promise<BuildResult> {
  const t0 = performance.now();
  const workDir = await fs.mkdtemp(path.join(os.tmpdir(), "html-maker-"));

  // 1. 스캐폴드 복사 (node_modules·dist 제외 — 수 KB라 즉시 끝난다)
  await fs.cp(SCAFFOLD, workDir, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(SCAFFOLD, src);
      return !rel.startsWith("node_modules") && !rel.startsWith("dist");
    },
  });

  // 2. 의존성은 복사하지 않고 링크한다
  await fs.symlink(path.join(SCAFFOLD, "node_modules"), path.join(workDir, "node_modules"), "dir");

  // 3. 생성 파일 덮어쓰기 — 경로는 신뢰하지 않는다 (설계 §10)
  for (const file of files) {
    const dest = safeResolve(workDir, file.path);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, file.content, "utf8");
  }

  const prepare = performance.now() - t0;
  const t1 = performance.now();

  // 4. 빌드
  const vite = path.join(SCAFFOLD, "node_modules", "vite", "bin", "vite.js");
  let ok = true;
  let log = "";
  try {
    const { stdout, stderr } = await exec(process.execPath, [vite, "build"], {
      cwd: workDir,
      timeout: BUILD_TIMEOUT_MS,
      maxBuffer: 8 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: "1" },
    });
    log = [stdout, stderr].filter(Boolean).join("\n").trim();
  } catch (err) {
    ok = false;
    const e = err as { stdout?: string; stderr?: string; message?: string; killed?: boolean };
    log = [e.stdout, e.stderr, e.killed ? `빌드 타임아웃 (${BUILD_TIMEOUT_MS}ms 초과)` : e.message]
      .filter(Boolean)
      .join("\n")
      .trim();
  }

  const build = performance.now() - t1;
  return {
    ok,
    distDir: ok ? path.join(workDir, "dist") : null,
    log,
    workDir,
    ms: { prepare: Math.round(prepare), build: Math.round(build), total: Math.round(prepare + build) },
  };
}

/** `../`·절대경로로 작업 디렉터리를 벗어나는 경로를 거부한다. */
export function safeResolve(root: string, relPath: string): string {
  if (path.isAbsolute(relPath)) throw new Error(`절대경로 거부: ${relPath}`);
  const dest = path.resolve(root, relPath);
  const prefix = root.endsWith(path.sep) ? root : root + path.sep;
  if (!dest.startsWith(prefix)) throw new Error(`경로 탈출 거부: ${relPath}`);
  return dest;
}

export async function dirSize(dir: string): Promise<number> {
  let total = 0;
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    total += entry.isDirectory() ? await dirSize(p) : (await fs.stat(p)).size;
  }
  return total;
}
