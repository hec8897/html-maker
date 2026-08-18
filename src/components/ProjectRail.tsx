import Link from "next/link";
import { EXAMPLES } from "@/core/build/fixtures";

/** 좌측 프로젝트 목록. 3단계에서 픽스처 대신 DB 조회로 바뀐다. */
export function ProjectRail({ activeId }: { activeId: string }) {
  return (
    <nav className="flex w-[200px] flex-none flex-col border-r border-line bg-panel/40">
      <div className="flex items-center justify-between px-3.5 py-3 text-xs text-muted">
        <span>프로젝트</span>
        <Link href="/new" className="text-accent" title="새 프로젝트">
          + 새로
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto pb-2">
        {Object.entries(EXAMPLES).map(([id, project]) => {
          const active = id === activeId;
          return (
            <Link
              key={id}
              href={`/p/${id}`}
              className={`block border-l-2 px-3.5 py-2.5 text-[13px] ${
                active
                  ? "border-accent bg-selected text-accent"
                  : "border-transparent text-label hover:bg-panel"
              }`}
            >
              <div className="truncate">{project.name}</div>
              <div className="mt-0.5 text-[11px] text-muted">
                {project.kind === "landing" ? "랜딩페이지" : "이메일"}
              </div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
