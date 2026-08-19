import Link from "next/link";
import { EXAMPLES, GENERATED } from "@/core/build/fixtures";
import { listProjects } from "@/core/db";

// 디자인·빌드 확인용 고정 항목. 실제 생성물과 성격이 달라 목록을 분리해 둔다.
const FIXTURES = [
  ...Object.entries(EXAMPLES).map(([id, p]) => ({ id, name: p.name })),
  { id: GENERATED.id, name: GENERATED.name },
];

/** 좌측 프로젝트 목록. 서버 컴포넌트라 DB를 직접 읽는다. */
export function ProjectRail({ activeId }: { activeId: string }) {
  const projects = listProjects();

  return (
    <nav className="flex w-[210px] flex-none flex-col border-r border-line bg-panel/40">
      <div className="flex items-center justify-between px-3.5 py-3 text-xs text-muted">
        <span>프로젝트 {projects.length > 0 && `(${projects.length})`}</span>
        <Link href="/new" className="text-accent" title="새 프로젝트">
          + 새로
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto pb-2">
        {projects.length === 0 && (
          <p className="px-3.5 py-2 text-[11px] leading-relaxed text-muted">
            아직 만든 프로젝트가 없습니다.
          </p>
        )}

        {projects.map((p) => (
          <Item key={p.id} id={p.id} name={p.name} note={new Date(p.createdAt).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} active={p.id === activeId} />
        ))}

        <div className="mt-3 border-t border-line px-3.5 pb-1 pt-3 text-[11px] text-muted">예시</div>
        {FIXTURES.map((f) => (
          <Item key={f.id} id={f.id} name={f.name} note="고정 예시" active={f.id === activeId} />
        ))}
      </div>
    </nav>
  );
}

function Item({
  id,
  name,
  note,
  active,
}: {
  id: string;
  name: string;
  note: string;
  active: boolean;
}) {
  return (
    <Link
      href={`/p/${id}`}
      className={`block border-l-2 px-3.5 py-2.5 text-[13px] ${
        active ? "border-accent bg-selected text-accent" : "border-transparent text-label hover:bg-panel"
      }`}
    >
      <div className="truncate">{name}</div>
      <div className="mt-0.5 text-[11px] text-muted">{note}</div>
    </Link>
  );
}
