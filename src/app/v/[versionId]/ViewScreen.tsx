import { buildLandingHTML } from "@/mocks/preview";

export function ViewScreen({ scenario }: { scenario?: string }) {
  return (
    <>
      <header className="flex h-[60px] flex-none items-center gap-3 border-b border-line px-5">
        <span className="text-[15px] font-semibold text-accent">HTML MAKER</span>
        <span className="rounded border border-line bg-panel px-2 py-[3px] text-xs text-muted">
          읽기 전용 공유 미리보기
        </span>
      </header>

      <div className="flex min-h-0 flex-1 items-center justify-center bg-stage">
        {scenario === "failed" ? (
          <div className="text-center text-sm text-muted">
            <div className="mb-3 text-[32px] text-danger">!</div>
            이 버전은 생성에 실패했습니다.
          </div>
        ) : scenario === "notfound" ? (
          <div className="text-center text-sm text-muted">
            <div className="mb-3 text-[32px] text-line-soft">404</div>
            존재하지 않는 버전입니다.
          </div>
        ) : (
          <iframe
            title="공유 미리보기"
            srcDoc={buildLandingHTML("공유된 프로젝트", 3)}
            className="size-full border-none bg-white"
          />
        )}
      </div>
    </>
  );
}
