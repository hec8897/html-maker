import { startFollowUp, startGeneration } from "@/core/jobs";

/** 설계 §5: projectId/versionId만 즉시 반환하고 작업은 백그라운드에서 돈다 */
export async function POST(req: Request) {
  let body: { prompt?: unknown; kind?: unknown; projectId?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "JSON 본문이 필요하다" }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) return Response.json({ error: "prompt 가 비어 있다" }, { status: 400 });
  if (prompt.length > 4000) return Response.json({ error: "prompt 가 너무 길다" }, { status: 400 });

  if (body.kind === "email") {
    return Response.json({ error: "이메일 kind 는 아직 지원하지 않는다" }, { status: 400 });
  }

  // projectId 가 오면 후속 수정 요청이다 — 직전 파일셋 위에 다음 버전을 만든다
  if (typeof body.projectId === "string") {
    try {
      return Response.json(startFollowUp(body.projectId, prompt), { status: 202 });
    } catch (err) {
      return Response.json({ error: err instanceof Error ? err.message : "실패" }, { status: 400 });
    }
  }

  const { projectId, versionId } = startGeneration(prompt, "landing");
  return Response.json({ projectId, versionId }, { status: 202 });
}
