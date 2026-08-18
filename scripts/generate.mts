// 프롬프트 → LLM → 변환까지 한 번에 돌린다.
// node --env-file-if-exists=.env.local scripts/generate.mts "커피 정기배송 서비스 랜딩페이지"
import fs from "node:fs/promises";
import path from "node:path";
import { dirSize } from "../src/core/build/landing.ts";
import { GENERATED } from "../src/core/build/fixtures.ts";
import { generateAndBuild } from "../src/core/generate.ts";

const prompt = process.argv.slice(2).join(" ").trim();
if (!prompt) {
  console.error('사용법: node --env-file-if-exists=.env.local scripts/generate.mts "만들고 싶은 페이지 설명"');
  process.exit(1);
}

const kb = (n: number) => `${(n / 1024).toFixed(0)}KB`;
console.log(`모델: ${process.env.OPENAI_MODEL}\n요청: ${prompt}\n`);

const result = await generateAndBuild(prompt);

for (const [i, { llm, build }] of result.attempts.entries()) {
  console.log(`[${i + 1}회차]`);
  console.log(`  LLM   ${(llm.ms / 1000).toFixed(1)}초  in ${llm.usage.inputTokens} / out ${llm.usage.outputTokens} (reasoning ${llm.usage.reasoningTokens ?? 0})`);
  console.log(`  파일  ${llm.files.length}개  ${llm.files.map((f) => f.path).join(", ")}`);
  console.log(`  빌드  ${build.ms.total}ms  ${build.ok ? "성공" : "실패"}`);
  console.log(`  요약  ${llm.summary}`);
  if (!build.ok) console.log(build.log.split("\n").slice(0, 8).map((l) => "        " + l).join("\n"));
}

const last = result.attempts.at(-1)!;
const outDir = path.resolve(GENERATED.distDir);
await fs.rm(path.dirname(outDir), { recursive: true, force: true });

if (result.ok && last.build.distDir) {
  await fs.cp(last.build.distDir, outDir, { recursive: true });
  console.log(`\n산출물 ${kb(await dirSize(outDir))} → ${GENERATED.distDir}`);
  console.log(`브라우저에서 보기:`);
  console.log(`  http://localhost:3000/p/${GENERATED.id}          (앱 안 iframe)`);
  console.log(`  http://localhost:3000/api/preview/${GENERATED.id}/index.html  (산출물만)`);
} else {
  // 실패해도 조용히 버리지 않는다 (설계 §9)
  const srcDir = path.join(path.dirname(outDir), "src");
  for (const f of last.llm.files) {
    const dest = path.join(srcDir, f.path);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, f.content, "utf8");
  }
  await fs.writeFile(path.join(path.dirname(outDir), "build.log"), last.build.log, "utf8");
  console.log(`\n실패. 소스와 로그를 남겼다: ${path.dirname(GENERATED.distDir)}/`);
  process.exitCode = 1;
}
