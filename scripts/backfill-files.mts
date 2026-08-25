/**
 * files_json 이 없던 시절 버전의 소스를 복구한다. `node scripts/backfill-files.mts`
 *
 * 빌드 임시 디렉터리(os.tmpdir()/html-maker-*)가 지워지지 않고 남아 있어서, dist 의
 * 해시된 에셋 파일명으로 버전과 짝지을 수 있다. 재부팅하면 임시 디렉터리가 날아가므로
 * 이 스크립트는 그때까지만 유효하다.
 *
 * ponytail: 일회성이다. 앞으로 생성되는 버전은 처음부터 소스를 저장한다.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { db, getVersionFiles, patchVersion } from "../src/core/db.ts";
import type { FileEntry } from "../src/types.ts";

// 스캐폴드가 소유한 파일 — LLM 이 만든 것이 아니라 복구 대상이 아니다
const SCAFFOLD_OWNED = new Set(["src/main.tsx", "src/index.css"]);

const assetKey = (dist: string) => {
  try {
    return fs.readdirSync(path.join(dist, "assets")).sort().join(",");
  } catch {
    return null;
  }
};

const tmp = os.tmpdir();
const workDirs = fs
  .readdirSync(tmp)
  .filter((n) => n.startsWith("html-maker-"))
  .map((n) => path.join(tmp, n));

const byAssets = new Map<string, string>();
for (const dir of workDirs) {
  const key = assetKey(path.join(dir, "dist"));
  if (key) byAssets.set(key, dir);
}
console.log(`임시 디렉터리 ${workDirs.length}개, dist 있는 것 ${byAssets.size}개`);

function readSrc(workDir: string): FileEntry[] {
  const root = path.join(workDir, "src");
  const out: FileEntry[] = [];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        walk(full);
        continue;
      }
      const rel = path.relative(workDir, full);
      if (!SCAFFOLD_OWNED.has(rel)) out.push({ path: rel, content: fs.readFileSync(full, "utf8") });
    }
  };
  walk(root);
  return out;
}

const rows = db
  .prepare("select id, dist_dir from versions where dist_dir is not null and files_json is null")
  .all() as { id: string; dist_dir: string }[];

for (const row of rows) {
  const key = assetKey(row.dist_dir);
  const workDir = key ? byAssets.get(key) : undefined;
  if (!workDir) {
    console.log(`${row.id}: 짝을 못 찾았다 (임시 디렉터리가 사라짐)`);
    continue;
  }
  const files = readSrc(workDir);
  patchVersion(row.id, { files });
  console.log(`${row.id}: 파일 ${files.length}개 복구 ← ${path.basename(workDir)}`);
  if (!getVersionFiles(row.id)?.some((f) => f.path === "src/App.tsx")) {
    console.log(`  주의: src/App.tsx 가 없다`);
  }
}

console.log(`대상 ${rows.length}개 처리 완료`);
