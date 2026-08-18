import type { Kind } from "../types";
// Node로 직접 실행되는 경로라 확장자를 명시한다 (tsconfig: allowImportingTsExtensions)
import { type BuildResult, buildLanding } from "./build/landing.ts";
import { generateFileset, type LlmResult } from "./llm.ts";
import { retryPrompt, systemPrompt } from "./prompt.ts";

export type Attempt = { llm: LlmResult; build: BuildResult };

export type GenerateResult = {
  ok: boolean;
  /** 1 또는 2. 2면 빌드 실패로 한 번 다시 물었다는 뜻 */
  attempts: Attempt[];
};

/**
 * 설계 §5 파이프라인. 검증(validate.ts)과 업로드는 아직 없다.
 * 생성 → 빌드 → 실패하면 에러를 붙여 1회 재시도.
 */
export async function generateAndBuild(
  prompt: string,
  kind: Kind = "landing",
  onStage?: (stage: "generating" | "building") => void,
): Promise<GenerateResult> {
  const system = systemPrompt(kind);
  const attempts: Attempt[] = [];

  onStage?.("generating");
  const first = await generateFileset(system, prompt);
  onStage?.("building");
  const firstBuild = await buildLanding(first.files);
  attempts.push({ llm: first, build: firstBuild });
  if (firstBuild.ok) return { ok: true, attempts };

  // 재시도 1회 — 여기서 또 실패하면 소스와 로그를 남기고 사용자에게 노출한다
  onStage?.("generating");
  const second = await generateFileset(system, retryPrompt(first.files, firstBuild.log));
  onStage?.("building");
  const secondBuild = await buildLanding(second.files);
  attempts.push({ llm: second, build: secondBuild });

  return { ok: secondBuild.ok, attempts };
}
