// 파일셋 → 정적 산출물 변환을 CLI로 돌려보고 시간을 측정한다.
// 저장소 루트에서: node scripts/build-fixture.ts [섹션수...]
import fs from "node:fs/promises";
import { brokenFixture, landingFixture } from "../src/core/build/fixtures.ts";
import { buildLanding, dirSize } from "../src/core/build/landing.ts";

const kb = (n: number) => `${(n / 1024).toFixed(0)}KB`;

const args = process.argv.slice(2);
const counts = args.filter((a) => /^\d+$/.test(a)).map(Number);
const sectionCounts = counts.length > 0 ? counts : [4, 49];

for (const sections of sectionCounts) {
  const files = landingFixture(sections);
  const r = await buildLanding(files);
  console.log(
    `파일 ${String(files.length).padStart(2)}개  ` +
      `준비 ${String(r.ms.prepare).padStart(4)}ms  ` +
      `빌드 ${String(r.ms.build).padStart(5)}ms  ` +
      `합계 ${String(r.ms.total).padStart(5)}ms  ` +
      `dist ${r.distDir ? kb(await dirSize(r.distDir)) : "-"}  ` +
      `${r.ok ? "성공" : "실패"}`,
  );
  if (!r.ok) console.log(r.log);
  if (r.workDir) await fs.rm(r.workDir, { recursive: true, force: true });
}

// 실패 경로 확인
const broken = await buildLanding(brokenFixture());
console.log(`\n깨진 파일셋 → ${broken.ok ? "성공(예상과 다름!)" : "실패(정상)"}  ${broken.ms.total}ms`);
if (!broken.ok) console.log(broken.log.split("\n").slice(0, 6).join("\n"));
if (broken.workDir) await fs.rm(broken.workDir, { recursive: true, force: true });
