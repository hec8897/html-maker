/**
 * core 자체 점검. `node scripts/check.mts`
 * 마이그레이션, 파일셋 저장 왕복, 수정 요청 병합이 깨지면 여기서 터진다. LLM 은 부르지 않는다.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "html-maker-check-"));
const dbPath = path.join(dir, "t.db");

// files_json 이 없던 구버전 스키마를 만들어 둔다
const old = new DatabaseSync(dbPath);
old.exec(`
  create table projects (id text primary key, name text not null, kind text not null, created_at text not null);
  create table versions (
    id text primary key, project_id text not null references projects(id),
    n integer not null, status text not null, dist_dir text, summary text,
    error_log text, attempts integer not null default 0, created_at text not null
  );
  insert into projects values ('p-old', '기존 프로젝트', 'landing', '2026-01-01T00:00:00Z');
`);
old.close();

process.env.DB_PATH = dbPath;
const db = await import("../src/core/db.ts");

const cols = (db.db.prepare("pragma table_info(versions)").all() as { name: string }[]).map((c) => c.name);
assert.ok(cols.includes("files_json"), "마이그레이션이 files_json 을 추가하지 못했다");

const project = db.createProject("점검", "landing");
const v1 = db.createVersion(project.id);
assert.equal(db.getVersionFiles(v1.id), null);

const files = [{ path: "src/App.tsx", content: "export default () => <div>안녕</div>;" }];
db.patchVersion(v1.id, { files, status: "ready" });
assert.deepEqual(db.getVersionFiles(v1.id), files);
assert.deepEqual(db.latestFiles(project.id), files);

// 다음 버전은 파일이 없어도 latestFiles 는 직전 파일셋을 준다 (수정 요청의 기준)
db.createVersion(project.id);
assert.deepEqual(db.latestFiles(project.id), files);

// 프로젝트 경계를 넘지 않는다
assert.equal(db.latestFiles("p-old"), null);

const { editPrompt } = await import("../src/core/prompt.ts");
const prompt = editPrompt(files, "버튼을 초록색으로");
assert.ok(prompt.includes("버튼을 초록색으로") && prompt.includes("src/App.tsx"));

// 수정 요청은 바뀐 파일만 온다 — 병합 결과가 전체 파일셋이어야 빌드가 된다
const { merge } = await import("../src/core/generate.ts");
const base = [
  { path: "src/App.tsx", content: "app v1" },
  { path: "src/components/Hero.tsx", content: "hero v1" },
  { path: "src/components/Footer.tsx", content: "footer v1" },
];
const merged = merge(base, [
  { path: "src/components/Hero.tsx", content: "hero v2" },
  { path: "src/components/Cta.tsx", content: "cta v1" },
]);
assert.deepEqual(
  merged.map((f) => `${f.path}=${f.content}`),
  ["src/App.tsx=app v1", "src/components/Hero.tsx=hero v2", "src/components/Footer.tsx=footer v1", "src/components/Cta.tsx=cta v1"],
  "병합은 기존 순서를 지키고 바뀐 파일만 덮어써야 한다",
);
assert.deepEqual(merge(base, []), base, "빈 응답은 기존 파일셋을 그대로 둔다");

// 파일셋 검증 — vite 빌드는 임의 코드 실행이라 여기가 실질적인 신뢰 경계다
const { validateFiles } = await import("../src/core/build/landing.ts");
const app = { path: "src/App.tsx", content: "export default () => null;" };
assert.deepEqual(validateFiles([app, { path: "src/components/Hero.tsx", content: "x" }]), []);

const rejected: [string, string][] = [
  ["vite.config.ts", "빌드 설정"],
  ["package.json", "의존성"],
  ["src/../vite.config.ts", "정규화 우회"],
  ["../../etc/passwd", "상위 탈출"],
  ["/etc/passwd", "절대경로"],
  ["src/main.tsx", "스캐폴드 소유"],
  ["src/index.css", "스캐폴드 소유"],
  ["src/evil.sh", "확장자"],
];
for (const [p, why] of rejected) {
  assert.ok(validateFiles([app, { path: p, content: "x" }]).length > 0, `막아야 한다(${why}): ${p}`);
}

assert.ok(validateFiles([{ path: "src/components/Hero.tsx", content: "x" }]).length > 0, "App.tsx 없으면 거부");
assert.ok(validateFiles([{ ...app, content: "x".repeat(3 * 1024 * 1024) }]).length > 0, "크기 상한");

db.db.close();
fs.rmSync(dir, { recursive: true, force: true });
console.log("ok");
