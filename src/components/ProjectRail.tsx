import Link from "next/link";
import { EXAMPLES, GENERATED } from "@/core/build/fixtures";

const PROJECTS = [
  ...Object.entries(EXAMPLES).map(([id, p]) => ({ id, name: p.name, note: "랜딩페이지" })),
  { id: GENERATED.id, name: GENERATED.name, note: "LLM 생성" },
];

/** 좌측 프로젝트 목록. 3단계에서 픽스처 대신 DB 조회로 바뀐다. */
type Item = { id: string; name: string; note: string };

export function ProjectRail({ activeId, extra }: { activeId: string; extra?: Item | null }) {
  const items = extra ? [extra, ...PROJECTS] : PROJECTS;
  return (
    <nav className="flex w-[200px] flex-none flex-col border-r border-line bg-panel/40">
      <div className="flex items-center justify-between px-3.5 py-3 text-xs text-muted">
        <span>프로젝트</span>
        <Link href="/new" className="text-accent" title="새 프로젝트">
          + 새로
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto pb-2">
        {items.map(({ id, name, note }) => {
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
              <div className="truncate">{name}</div>
              <div className="mt-0.5 text-[11px] text-muted">{note}</div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
