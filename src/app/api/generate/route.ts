import { createJob, runJob } from "@/core/jobs";

/** 설계 §5: versionId만 즉시 반환하고 작업은 백그라운드에서 돈다 */
export async function POST(req: Request) {
  let body: { prompt?: unknown; kind?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "JSON 본문이 필요하다" }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) return Response.json({ error: "prompt 가 비어 있다" }, { status: 400 });
  if (prompt.length > 4000) return Response.json({ error: "prompt 가 너무 길다" }, { status: 400 });

  const kind = body.kind === "email" ? "email" : "landing";
  if (kind === "email") {
    return Response.json({ error: "이메일 kind 는 아직 지원하지 않는다" }, { status: 400 });
  }

  const job = createJob(prompt, kind);
  runJob(job);

  return Response.json({ versionId: job.id }, { status: 202 });
}
