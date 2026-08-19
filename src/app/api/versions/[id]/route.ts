import { getVersion } from "@/core/db";

/** 핸드오프 문서 §4의 폴링 대상. ready/failed 가 되면 클라이언트가 폴링을 멈춘다. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const version = getVersion(id);
  if (!version) return Response.json({ error: "없는 버전" }, { status: 404 });

  return Response.json(
    {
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
