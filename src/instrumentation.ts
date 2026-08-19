/** Next 서버 시작 시 한 번 실행된다. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const g = globalThis as { __htmlMakerBooted?: boolean };
  if (g.__htmlMakerBooted) return;
  g.__htmlMakerBooted = true;

  const { cleanupStaleVersions } = await import("./core/db");
  const cleaned = cleanupStaleVersions();
  if (cleaned > 0) console.log(`[db] 중단된 작업 ${cleaned}건을 failed 로 정리했다`);
}
