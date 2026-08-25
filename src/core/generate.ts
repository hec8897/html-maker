import type { FileEntry, Kind } from "../types";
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

/** 같은 경로는 새 파일이 이긴다. 수정 요청은 바뀐 파일만 오므로 나머지는 base 가 채운다. */
export function merge(base: FileEntry[], next: FileEntry[]): FileEntry[] {
  const byPath = new Map(base.map((f) => [f.path, f]));
  for (const f of next) byPath.set(f.path, f);
  return [...byPath.values()];
}

/**
 * 설계 §5 파이프라인. 검증(validate.ts)과 업로드는 아직 없다.
 * 생성 → 빌드 → 실패하면 에러를 붙여 1회 재시도.
 *
 * base 를 주면 LLM 응답을 그 위에 병합한다 (대화형 수정). attempts 에는 병합된 전체 파일셋이 담긴다.
 */
export async function generateAndBuild(
  prompt: string,
  kind: Kind = "landing",
  onStage?: (stage: "generating" | "building") => void,
  base: FileEntry[] = [],
): Promise<GenerateResult> {
  const system = systemPrompt(kind);
  const attempts: Attempt[] = [];

  onStage?.("generating");
  const first = await generateFileset(system, prompt);
  const firstFiles = merge(base, first.files);
  onStage?.("building");
  const firstBuild = await buildLanding(firstFiles);
  attempts.push({ llm: { ...first, files: firstFiles }, build: firstBuild });
  if (firstBuild.ok) return { ok: true, attempts };

  // 재시도 1회 — 여기서 또 실패하면 소스와 로그를 남기고 사용자에게 노출한다
  onStage?.("generating");
  const second = await generateFileset(system, retryPrompt(firstFiles, firstBuild.log));
  const secondFiles = merge(firstFiles, second.files);
  onStage?.("building");
  const secondBuild = await buildLanding(secondFiles);
  attempts.push({ llm: { ...second, files: secondFiles }, build: secondBuild });

  return { ok: secondBuild.ok, attempts };
}
