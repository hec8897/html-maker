import type { FileEntry, Message, Preset, Status } from "@/types";

export const PRESETS: Preset[] = [
  { id: "preset-1", name: "팀 기본 프리셋" },
  { id: "preset-2", name: "마케팅 캠페인 프리셋" },
];

export const STATUS_LABEL: Record<Status, string> = {
  generating: "생성 중",
  building: "빌드 중",
  uploading: "업로드 중",
  ready: "완료",
  failed: "실패",
};

// 실제 파이프라인의 단계 전환 타이밍을 흉내낸다. 폴링 UI가 진짜로 도는지 여기서 검증된다.
export const LIFECYCLE_MS = { building: 3000, uploading: 7000, done: 8000 } as const;

export const ERROR_LOG = [
  "Build failed: src/components/Hero.tsx:14",
  "Type error: Property 'variant' does not exist on type 'ButtonProps'.",
  "  12 |   return (",
  '  13 |     renderButton({ variant: "primary", size: "lg" })',
  "     |       ^",
  "Exit code 1",
].join("\n");

let seq = 0;
export function makeMessage(
  role: Message["role"],
  content: string,
  versionId: string | null = null,
): Message {
  seq += 1;
  return { id: `m-${seq}`, role, content, versionId };
}

export function shortMessages(n: number): Message[] {
  return [
    makeMessage("user", "랜딩페이지 카피 좀 더 강하게 수정해줘"),
    makeMessage("assistant", `히어로 카피를 액션 지향적으로 수정하고 CTA 문구를 바꿨습니다. (v${n})`, `v${n}`),
  ];
}

export function longMessages(): Message[] {
  const asks = [
    "헤드라인 더 강하게",
    "버튼 색을 좀 더 눈에 띄게",
    "피처 섹션 3개로 줄여줘",
    "푸터에 링크 추가해줘",
    "히어로 이미지 위치 바꿔줘",
    "모바일에서 여백 줄여줘",
    "CTA 문구 다시 써줘",
    "전체적으로 톤 다운해줘",
    "섹션 순서 바꿔줘",
    "가격 표 추가해줘",
  ];
  return asks.flatMap((ask, i) => [
    makeMessage("user", ask),
    makeMessage("assistant", `반영했습니다. 변경 요약을 확인해주세요. (v${i + 2})`, `v${i + 2}`),
  ]);
}

export function fileSet(count: number): FileEntry[] {
  const base: FileEntry[] = [
    { path: "src/App.tsx", content: "export default function App() {\n  return <Hero />;\n}" },
    {
      path: "src/components/Hero.tsx",
      content: "export function Hero() {\n  return (\n    <section>\n      <h1>Placeholder</h1>\n    </section>\n  );\n}",
    },
    {
      path: "src/components/Footer.tsx",
      content: "export function Footer() {\n  return <footer>© placeholder</footer>;\n}",
    },
    { path: "src/styles/tailwind.config.ts", content: "export default {\n  theme: { extend: {} },\n};" },
    { path: "package.json", content: '{\n  "name": "landing",\n  "private": true\n}' },
  ];
  if (count <= base.length) return base;
  const extra = Array.from({ length: count - base.length }, (_, i) => {
    const num = String(i + 1).padStart(2, "0");
    return {
      path: `src/components/Section${num}.tsx`,
      content: `export function Section${i + 1}() {\n  return <section>Section ${i + 1}</section>;\n}`,
    };
  });
  return [...base, ...extra];
}
