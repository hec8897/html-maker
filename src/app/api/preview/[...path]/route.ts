import fs from "node:fs/promises";
import path from "node:path";
import { EXAMPLES, GENERATED } from "@/core/build/fixtures";
import { buildLanding, safeResolve } from "@/core/build/landing";
import { getVersion } from "@/core/db";

// ponytail: 예시별로 프로세스 메모리에 캐시한다. 3단계에서 versionId별 S3 prefix로 대체된다
const cache = new Map<string, Promise<string>>();

function buildOnce(key: string): Promise<string> | null {
  // CLI가 만들어둔 산출물은 빌드하지 않고 그대로 서빙한다
  if (key === GENERATED.id) return Promise.resolve(path.resolve(GENERATED.distDir));

  // UI에서 생성한 버전은 이미 빌드가 끝나 있다 (DB에 산출물 경로가 있다)
  if (key.startsWith("v-")) {
    const version = getVersion(key);
    return version?.distDir ? Promise.resolve(version.distDir) : null;
  }

  const example = EXAMPLES[key];
  if (!example) return null;

  let pending = cache.get(key);
  if (!pending) {
    pending = buildLanding(example.files()).then((r) => {
      if (!r.ok || !r.distDir) {
        cache.delete(key);
        throw new Error(r.log);
      }
      return r.distDir;
    });
    cache.set(key, pending);
  }
  return pending;
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".ico": "image/x-icon",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

export async function GET(_req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await ctx.params;
  // 첫 세그먼트가 예시 id, 나머지가 dist 안의 경로.
  // 상대경로 에셋(./assets/...)도 같은 prefix 아래로 들어온다.
  const [key, ...rest] = segments;

  const pending = buildOnce(key);
  if (!pending) return new Response(`없는 예시: ${key}`, { status: 404 });

  let distDir: string;
  try {
    distDir = await pending;
  } catch (err) {
    return new Response(`빌드 실패\n\n${(err as Error).message}`, {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }

  let file: string;
  try {
    file = safeResolve(distDir, rest.join("/"));
  } catch {
    return new Response("잘못된 경로", { status: 400 });
  }

  try {
    const body = await fs.readFile(file);
    return new Response(new Uint8Array(body), {
      headers: {
        "content-type": MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream",
        "cache-control": "no-store",
      },
    });
  } catch {
    return new Response("없는 파일", { status: 404 });
  }
}
