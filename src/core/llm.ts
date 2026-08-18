import type { FileEntry } from "../types";

// 설계는 120초였지만 실측에서 단순한 랜딩 요청이 110초를 썼다. 재시도까지 감안해 올렸다.
const TIMEOUT_MS = 240_000;

const FILESET_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string", description: "무엇을 만들었는지 한두 문장" },
    files: {
      type: "array",
      items: {
        type: "object",
        properties: {
          path: { type: "string", description: "저장소 기준 상대경로. 예: src/App.tsx" },
          content: { type: "string", description: "파일 전체 내용" },
        },
        required: ["path", "content"],
        additionalProperties: false,
      },
    },
  },
  required: ["summary", "files"],
  additionalProperties: false,
} as const;

export type Fileset = { summary: string; files: FileEntry[] };

export type LlmResult = Fileset & {
  ms: number;
  usage: { inputTokens?: number; outputTokens?: number; reasoningTokens?: number };
};

/**
 * 파일셋을 JSON 스키마로 강제해서 1콜에 받는다 (설계 §5).
 * 스키마 강제가 되므로 파싱 재시도 루프가 필요 없다.
 *
 * ponytail: 프로바이더는 openai 하나만 구현했다. Anthropic/Bedrock 은
 * 여기에 분기를 추가한다 — 호출부는 이 함수 시그니처만 안다.
 */
export async function generateFileset(system: string, user: string): Promise<LlmResult> {
  const provider = process.env.LLM_PROVIDER ?? "openai";
  if (provider !== "openai") throw new Error(`아직 지원하지 않는 LLM_PROVIDER: ${provider}`);

  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  if (!apiKey) throw new Error("OPENAI_API_KEY 가 없다 (.env.local 확인)");
  if (!model) throw new Error("OPENAI_MODEL 이 없다 (.env.local 확인)");

  const started = performance.now();
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      model,
      instructions: system,
      input: user,
      text: { format: { type: "json_schema", name: "fileset", strict: true, schema: FILESET_SCHEMA } },
    }),
  });

  if (!res.ok) {
    throw new Error(`LLM 호출 실패 HTTP ${res.status}: ${(await res.text()).slice(0, 500)}`);
  }

  const body = await res.json();
  const text: string | undefined =
    body.output_text ??
    body.output
      ?.flatMap((o: { content?: { type: string; text?: string }[] }) => o.content ?? [])
      .find((c: { type: string }) => c.type === "output_text")?.text;

  if (!text) throw new Error("응답에서 출력 텍스트를 찾지 못했다");

  const parsed = JSON.parse(text) as Fileset;
  return {
    ...parsed,
    ms: Math.round(performance.now() - started),
    usage: {
      inputTokens: body.usage?.input_tokens,
      outputTokens: body.usage?.output_tokens,
      reasoningTokens: body.usage?.output_tokens_details?.reasoning_tokens,
    },
  };
}
