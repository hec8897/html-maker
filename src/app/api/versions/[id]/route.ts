import { getVersion, getVersionFiles } from "@/core/db";

/** 핸드오프 문서 §4의 폴링 대상. ready/failed 가 되면 클라이언트가 폴링을 멈춘다. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const version = getVersion(id);
  if (!version) return Response.json({ error: "없는 버전" }, { status: 404 });

  // 소스는 수십 KB — 1초 폴링에 매번 싣지 않고 소스 보기를 열 때만 요청한다
  const withFiles = new URL(req.url).searchParams.get("files") === "1";

  return Response.json(
    {
      ...(withFiles ? { files: getVersionFiles(id) } : {}),
      id: version.id,
      projectId: version.projectId,
      n: version.n,
      status: version.status,
      summary: version.summary,
      errorLog: version.errorLog,
      attempts: version.attempts,
      createdAt: version.createdAt,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
