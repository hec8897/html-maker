import { getJob } from "@/core/jobs";

/** 핸드오프 문서 §4의 폴링 대상. ready/failed 가 되면 클라이언트가 폴링을 멈춘다. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const job = getJob(id);
  if (!job) return Response.json({ error: "없는 버전" }, { status: 404 });

  return Response.json(
    {
      id: job.id,
      status: job.status,
      prompt: job.prompt,
      summary: job.summary,
      errorLog: job.errorLog,
      attempts: job.attempts,
      files: job.files.map((f) => f.path),
      createdAt: job.createdAt,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
