import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { FileEntry, Kind, Message, Status, Version } from "../types";

// 도커에서는 볼륨(/data)으로 바뀐다. 개발에서는 저장소 안 .work/ 를 쓴다.
const DB_PATH = process.env.DB_PATH ?? ".work/html-maker.db";

export type ProjectRow = { id: string; name: string; kind: Kind; createdAt: string };

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(path.resolve(DB_PATH)), { recursive: true });
  const db = new DatabaseSync(path.resolve(DB_PATH));

  // WAL: 읽기와 쓰기가 서로를 막지 않는다. 단일 프로세스라 이걸로 충분하다.
  db.exec("pragma journal_mode = wal");
  db.exec("pragma foreign_keys = on");
  db.exec(`
    create table if not exists projects (
      id         text primary key,
      name       text not null,
      kind       text not null,
      created_at text not null
    );
    create table if not exists versions (
      id         text primary key,
      project_id text not null references projects(id) on delete cascade,
      n          integer not null,
      status     text not null,
      dist_dir   text,
      summary    text,
      error_log  text,
      attempts   integer not null default 0,
      files_json text,
      created_at text not null
    );
    create table if not exists messages (
      id         integer primary key autoincrement,
      project_id text not null references projects(id) on delete cascade,
      version_id text,
      role       text not null,
      content    text not null,
      created_at text not null
    );
    create index if not exists versions_by_project on versions(project_id, n);
    create index if not exists messages_by_project on messages(project_id, id);
  `);

  // create table if not exists 는 기존 DB 에 컬럼을 추가하지 않는다.
  // ponytail: 마이그레이션 프레임워크 없이 컬럼 하나씩 확인한다. 컬럼이 여러 개 쌓이면 목록으로 돌려라.
  const cols = db.prepare("pragma table_info(versions)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "files_json")) {
    try {
      db.exec("alter table versions add column files_json text");
    } catch {
      // 여러 프로세스가 같은 DB 를 동시에 열면(next build 는 워커 9개) 하나만 성공한다.
      // 뒤늦은 duplicate column / busy 는 앞선 프로세스가 이미 추가했다는 뜻이라 무시한다.
    }
  }

  return db;
}

/**
 * 진행 중이던 작업은 프로세스가 죽으면 영원히 그 상태로 남는다.
 *
 * 반드시 **서버 시작 시 한 번만** 불러야 한다 (src/instrumentation.ts).
 * 모듈 초기화에 두면 Next 가 모듈을 다시 평가할 때 돌아서, 방금 시작한 작업을 죽인다.
 */
export function cleanupStaleVersions(): number {
  const { changes } = db
    .prepare(
      "update versions set status = 'failed', error_log = ? where status in ('generating','building','uploading')",
    )
    .run("서버가 재시작되어 작업이 중단되었습니다.");
  return Number(changes);
}

// Next dev 의 핫 리로드가 모듈을 다시 평가해도 연결이 하나만 유지되게 한다.
const g = globalThis as { __htmlMakerDb?: DatabaseSync };
export const db: DatabaseSync = (g.__htmlMakerDb ??= open());

const now = () => new Date().toISOString();

export function createProject(name: string, kind: Kind): ProjectRow {
  const row: ProjectRow = {
    id: `p-${crypto.randomUUID().slice(0, 8)}`,
    name,
    kind,
    createdAt: now(),
  };
  db.prepare("insert into projects (id, name, kind, created_at) values (?, ?, ?, ?)").run(
    row.id,
    row.name,
    row.kind,
    row.createdAt,
  );
  return row;
}

export function getProject(id: string): ProjectRow | null {
  const r = db.prepare("select id, name, kind, created_at from projects where id = ?").get(id) as
    | { id: string; name: string; kind: string; created_at: string }
    | undefined;
  return r ? { id: r.id, name: r.name, kind: r.kind as Kind, createdAt: r.created_at } : null;
}

export function listProjects(limit = 50): ProjectRow[] {
  const rows = db
    .prepare("select id, name, kind, created_at from projects order by created_at desc limit ?")
    .all(limit) as { id: string; name: string; kind: string; created_at: string }[];
  return rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind as Kind, createdAt: r.created_at }));
}

export function createVersion(projectId: string): Version & { distDir: string | null } {
  const n =
    ((db.prepare("select max(n) as m from versions where project_id = ?").get(projectId) as { m: number | null })
      ?.m ?? 0) + 1;
  const id = `v-${crypto.randomUUID().slice(0, 8)}`;
  const createdAt = now();
  db.prepare(
    "insert into versions (id, project_id, n, status, created_at) values (?, ?, ?, 'generating', ?)",
  ).run(id, projectId, n, createdAt);
  return {
    id,
    projectId,
    n,
    status: "generating",
    storagePrefix: null,
    summary: null,
    errorLog: null,
    createdAt,
    distDir: null,
  };
}

export function patchVersion(
  id: string,
  patch: {
    status?: Status;
    distDir?: string | null;
    summary?: string | null;
    errorLog?: string | null;
    attempts?: number;
    files?: FileEntry[];
  },
): void {
  const sets: string[] = [];
  const args: (string | number | null)[] = [];
  if (patch.status !== undefined) (sets.push("status = ?"), args.push(patch.status));
  if (patch.files !== undefined) (sets.push("files_json = ?"), args.push(JSON.stringify(patch.files)));
  if (patch.distDir !== undefined) (sets.push("dist_dir = ?"), args.push(patch.distDir));
  if (patch.summary !== undefined) (sets.push("summary = ?"), args.push(patch.summary));
  if (patch.errorLog !== undefined) (sets.push("error_log = ?"), args.push(patch.errorLog));
  if (patch.attempts !== undefined) (sets.push("attempts = ?"), args.push(patch.attempts));
  if (sets.length === 0) return;
  db.prepare(`update versions set ${sets.join(", ")} where id = ?`).run(...args, id);
}

type VersionRow = {
  id: string;
  project_id: string;
  n: number;
  status: string;
  dist_dir: string | null;
  summary: string | null;
  error_log: string | null;
  attempts: number;
  created_at: string;
};

const toVersion = (r: VersionRow): Version & { distDir: string | null; attempts: number } => ({
  id: r.id,
  projectId: r.project_id,
  n: r.n,
  status: r.status as Status,
  storagePrefix: null,
  summary: r.summary,
  errorLog: r.error_log,
  createdAt: r.created_at,
  distDir: r.dist_dir,
  attempts: r.attempts,
});

export function getVersion(id: string) {
  const r = db.prepare("select * from versions where id = ?").get(id) as VersionRow | undefined;
  return r ? toVersion(r) : null;
}

/** 버전의 LLM 소스. 목록 조회에는 싣지 않는다 — 파일셋이 수십 KB 다. */
export function getVersionFiles(id: string): FileEntry[] | null {
  const r = db.prepare("select files_json from versions where id = ?").get(id) as
    | { files_json: string | null }
    | undefined;
  return r?.files_json ? (JSON.parse(r.files_json) as FileEntry[]) : null;
}

/** 수정 요청의 기준이 되는 직전 파일셋. 실패한 버전도 소스는 남아 있어 고쳐 쓸 수 있다. */
export function latestFiles(projectId: string): FileEntry[] | null {
  const r = db
    .prepare(
      "select files_json from versions where project_id = ? and files_json is not null order by n desc limit 1",
    )
    .get(projectId) as { files_json: string } | undefined;
  return r ? (JSON.parse(r.files_json) as FileEntry[]) : null;
}

export function listVersions(projectId: string) {
  const rows = db.prepare("select * from versions where project_id = ? order by n").all(projectId) as VersionRow[];
  return rows.map(toVersion);
}

export function addMessage(
  projectId: string,
  role: Message["role"],
  content: string,
  versionId: string | null = null,
): void {
  db.prepare(
    "insert into messages (project_id, version_id, role, content, created_at) values (?, ?, ?, ?, ?)",
  ).run(projectId, versionId, role, content, now());
}

export function listMessages(projectId: string): Message[] {
  const rows = db
    .prepare("select id, role, content, version_id from messages where project_id = ? order by id")
    .all(projectId) as { id: number; role: string; content: string; version_id: string | null }[];
  return rows.map((r) => ({
    id: `m-${r.id}`,
    role: r.role as Message["role"],
    content: r.content,
    versionId: r.version_id,
  }));
}
