import type { FileEntry, Kind } from "../types";

/**
 * 스캐폴드가 강제하는 제약을 프롬프트로 알려준다.
 * 같은 규칙을 validate.ts가 코드로도 막게 될 자리다 — 프롬프트는 지켜달라는 부탁이고, 검증이 보장이다.
 */
const LANDING_RULES = `너는 랜딩페이지를 만드는 프론트엔드 개발자다. 요청에 맞는 React 파일셋을 만들어라.

빌드 환경 (이미 준비돼 있고 바꿀 수 없다):
- React 19 + vite + Tailwind CSS v4
- src/main.tsx 가 src/App.tsx 의 default export 를 #root 에 렌더한다
- Tailwind 는 src/index.css 에서 이미 로드된다

반드시 지켜라:
- src/App.tsx 를 반드시 포함하고, default export 함수 컴포넌트여야 한다
- 수정 가능한 경로는 src/ 아래뿐이다. src/main.tsx, src/index.css, index.html, package.json, vite.config.ts 는 만들지도 수정하지도 마라
- import 는 react, react-dom, 그리고 네가 만든 파일의 상대경로만 허용된다. 다른 패키지를 import 하면 빌드가 실패한다
- 스타일은 Tailwind 유틸리티 클래스만 써라. 별도 CSS 파일이나 style 속성을 만들지 마라
- 이미지는 외부 URL 대신 색/그라디언트/도형과 텍스트로 표현해라
- 콘텐츠는 한국어로 쓰고, 실제로 읽을 수 있는 문장을 써라. lorem ipsum 이나 TODO 를 남기지 마라
- 섹션이 여러 개면 src/components/ 아래로 파일을 나눠라

품질 기준:
- 히어로, 핵심 가치 설명, CTA, 푸터는 기본으로 갖춰라
- 여백과 타이포 위계를 잡아라. 화면 폭이 좁아질 때도 깨지지 않게 해라`;

export function systemPrompt(kind: Kind): string {
  if (kind === "email") throw new Error("이메일 kind 는 5단계에서 지원한다");
  return LANDING_RULES;
}

/** 빌드가 깨졌을 때 에러 로그를 붙여 한 번 더 묻는다 (설계 §9, 재시도 1회) */
export function retryPrompt(previousFiles: FileEntry[], buildLog: string): string {
  const listing = previousFiles.map((f) => `--- ${f.path} ---\n${f.content}`).join("\n\n");
  return `직전에 만든 파일셋이 빌드에 실패했다. 에러를 읽고 고친 파일셋 전체를 다시 내놔라.

[빌드 에러]
${buildLog}

[직전 파일셋]
${listing}`;
}
