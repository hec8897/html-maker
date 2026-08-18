import type { FileEntry } from "../../types";

/**
 * 실제로 빌드가 되는 랜딩 파일셋. LLM 출력 자리에 넣는 대역이다.
 * 반환 파일 수 = sections + 1 (App.tsx)
 */
export function landingFixture(sections: number): FileEntry[] {
  const names = Array.from({ length: sections }, (_, i) => `Section${String(i + 1).padStart(2, "0")}`);

  const files: FileEntry[] = names.map((name) => ({
    path: `src/components/${name}.tsx`,
    content: `export function ${name}() {
  return (
    <section className="px-10 py-16 text-center">
      <h2 className="text-2xl font-semibold text-slate-900">${name}</h2>
      <p className="mt-2 text-slate-600">생성된 섹션 자리표시자입니다.</p>
    </section>
  );
}
`,
  }));

  files.push({
    path: "src/App.tsx",
    content: `${names.map((n) => `import { ${n} } from "./components/${n}";`).join("\n")}

export default function App() {
  return (
    <main className="min-h-screen bg-white">
      <section className="bg-slate-900 px-10 py-24 text-center text-white">
        <h1 className="text-4xl font-bold">생성된 랜딩페이지</h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-300">파일셋 빌드 검증용 픽스처입니다.</p>
        <a href="#" className="mt-7 inline-block rounded-md bg-emerald-400 px-7 py-3 text-sm font-semibold text-slate-900">
          지금 시작하기
        </a>
      </section>
${names.map((n) => `      <${n} />`).join("\n")}
      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500">
        © fixture — html-maker
      </footer>
    </main>
  );
}
`,
  });

  return files;
}

/** 두 번째 예시. 첫 번째와 레이아웃·톤이 다른 파일셋이어야 파이프라인이 입력에 따라 달라지는지 보인다. */
export function pricingFixture(): FileEntry[] {
  const plans = [
    { name: "Starter", price: "₩0", desc: "개인이 가볍게 시작할 때" },
    { name: "Team", price: "₩29,000", desc: "팀 단위 협업이 필요할 때", featured: true },
    { name: "Business", price: "₩89,000", desc: "규모가 커지고 관리가 필요할 때" },
  ];

  return [
    {
      path: "src/components/PlanCard.tsx",
      content: `export function PlanCard({ name, price, desc, featured }: {
  name: string; price: string; desc: string; featured?: boolean;
}) {
  return (
    <div className={\`flex flex-col rounded-xl border p-7 \${featured ? "border-indigo-500 bg-indigo-50" : "border-slate-200 bg-white"}\`}>
      <div className="text-sm font-semibold text-slate-500">{name}</div>
      <div className="mt-3 text-3xl font-bold text-slate-900">{price}</div>
      <p className="mt-2 flex-1 text-sm text-slate-600">{desc}</p>
      <button className={\`mt-6 rounded-lg px-4 py-2.5 text-sm font-semibold \${featured ? "bg-indigo-600 text-white" : "bg-slate-900 text-white"}\`}>
        선택하기
      </button>
    </div>
  );
}
`,
    },
    {
      path: "src/App.tsx",
      content: `import { PlanCard } from "./components/PlanCard";

const PLANS = ${JSON.stringify(plans, null, 2)};

export default function App() {
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white px-10 py-4 text-sm font-semibold text-slate-900">
        Acme
      </header>
      <section className="px-10 py-16 text-center">
        <h1 className="text-3xl font-bold text-slate-900">요금제</h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-slate-600">
          두 번째 예시 페이지입니다. 같은 파이프라인이 다른 파일셋을 변환했습니다.
        </p>
      </section>
      <section className="mx-auto grid max-w-4xl gap-5 px-10 pb-20 md:grid-cols-3">
        {PLANS.map((p) => (
          <PlanCard key={p.name} {...p} />
        ))}
      </section>
      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500">
        © fixture 2 — html-maker
      </footer>
    </main>
  );
}
`,
    },
  ];
}

/**
 * 생성된 프로젝트 대역. 지금은 픽스처지만 URL·좌측 목록·미리보기가 모두 이 id를 쓴다 —
 * 3단계에서 DB의 projects 테이블로 대체될 때 화면 쪽은 그대로 둘 수 있다.
 */
export const EXAMPLES: Record<string, { name: string; kind: "landing"; files: () => FileEntry[] }> = {
  "1": { name: "SaaS 랜딩", kind: "landing", files: () => landingFixture(4) },
  "2": { name: "요금제 페이지", kind: "landing", files: () => pricingFixture() },
};

export const EXAMPLE_IDS = Object.keys(EXAMPLES);

/** scripts/generate.mts 가 마지막으로 만든 산출물. 있으면 앱에서도 보인다. */
export const GENERATED = {
  id: "gen",
  name: "생성 결과 (CLI)",
  distDir: ".work/generated/dist",
} as const;

/** 빌드가 깨지는 파일셋 — 실패 경로와 에러 로그 노출을 확인하는 용도 */
export function brokenFixture(): FileEntry[] {
  return [
    {
      path: "src/App.tsx",
      content: `import { Missing } from "./components/DoesNotExist";

export default function App() {
  return <Missing />;
}
`,
    },
  ];
}
