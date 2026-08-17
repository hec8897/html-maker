"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/new", label: "/new" },
  { href: "/p/demo", label: "/p/[id]" },
  { href: "/v/demo", label: "/v/[id]" },
];

const SCENARIOS: Record<string, { mock?: string; label: string }[]> = {
  new: [
    { label: "기본" },
    { mock: "no-presets", label: "프리셋 없음" },
    { mock: "invalid", label: "검증 실패" },
    { mock: "submitting", label: "제출 중" },
  ],
  p: [
    { label: "라이브 진행" },
    { mock: "generating", label: "generating" },
    { mock: "building", label: "building" },
    { mock: "uploading", label: "uploading" },
    { mock: "ready", label: "ready" },
    { mock: "failed", label: "failed" },
    { mock: "empty-history", label: "이력 비어있음" },
    { mock: "long-history", label: "이력 긴 경우" },
    { mock: "source5", label: "소스 5개" },
    { mock: "source50", label: "소스 50개" },
    { mock: "email", label: "email kind" },
  ],
  v: [
    { label: "ready" },
    { mock: "failed", label: "failed" },
    { mock: "notfound", label: "없는 버전(404)" },
  ],
};

export function QaBar() {
  const pathname = usePathname();
  const segment = pathname.split("/")[1] ?? "";
  const scenarios = SCENARIOS[segment] ?? [];

  return (
    <div className="flex flex-none flex-wrap items-center gap-2.5 border-b border-line bg-panel px-5 py-3.5 text-[13px] text-muted">
      <span className="font-semibold text-label">QA · 상태 전환</span>
      <span className="h-[22px] w-px bg-line" />

      <div className="flex items-center gap-4">
        {NAV.map((item) => {
          const active = pathname.startsWith(item.href.split("/").slice(0, 2).join("/"));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`border-b-[1.5px] px-0.5 py-1 font-mono text-[13px] ${
                active
                  ? "border-accent font-semibold text-accent"
                  : "border-transparent text-muted"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      {scenarios.length > 0 && <span className="h-[22px] w-px bg-line" />}

      {scenarios.map((s) => (
        <Link
          key={s.label}
          href={s.mock ? `${pathname}?mock=${s.mock}` : pathname}
          className="whitespace-nowrap rounded-md border border-line bg-panel px-3 py-[7px] text-xs text-label"
        >
          {s.label}
        </Link>
      ))}
    </div>
  );
}
