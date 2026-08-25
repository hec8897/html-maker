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

섹션 분리 (수정 요청이 오면 해당 파일만 다시 만들기 때문에 반드시 지켜라):
- 섹션 하나 = 파일 하나. src/components/Hero.tsx 처럼 PascalCase 이름에 default export 함수 컴포넌트
- src/App.tsx 는 섹션 컴포넌트를 import 해서 순서대로 조립만 한다. App.tsx 안에 마크업을 직접 쓰지 마라
- 섹션 이름은 역할이 드러나게 지어라 (Hero, Features, Pricing, Testimonials, Faq, Cta, Footer 등)
- 한 섹션에서만 쓰는 데이터·상수는 그 섹션 파일 안에 둬라. 공용 파일로 빼지 마라

품질 기준:
- 히어로, 핵심 가치 설명, CTA, 푸터는 기본으로 갖춰라
- 여백과 타이포 위계를 잡아라. 화면 폭이 좁아질 때도 깨지지 않게 해라`;

export function systemPrompt(kind: Kind): string {
  if (kind === "email") throw new Error("이메일 kind 는 5단계에서 지원한다");
  return LANDING_RULES;
}

const listFiles = (files: FileEntry[]) =>
  files.map((f) => `--- ${f.path} ---\n${f.content}`).join("\n\n");

/**
 * 대화형 수정 (설계 §2). 바뀐 파일만 받아 서버에서 병합한다 — 전체 재생성은 출력 토큰과 시간을 5배 쓴다.
 * 병합이므로 파일 삭제·이름변경은 표현할 수 없다. 필요해지면 스키마에 삭제 목록을 추가한다.
 */
export function editPrompt(previousFiles: FileEntry[], request: string): string {
  return `아래는 지금 화면에 떠 있는 파일셋이다. 사용자의 수정 요청을 반영해라.

**바뀐 파일만 내놔라.** 손대지 않은 파일은 응답에 포함하지 마라 — 서버가 기존 파일셋에 덮어쓴다.
- 새 섹션을 추가하면 그 파일과, import 가 바뀐 src/App.tsx 를 함께 내놔라
- 내놓는 파일은 일부가 아니라 그 파일의 전체 내용이어야 한다
- 요청이 특정 섹션에 한정되면 그 섹션 파일 하나만 오는 게 정상이다

[수정 요청]
${request}

[현재 파일셋]
${listFiles(previousFiles)}`;
}

/** 빌드가 깨졌을 때 에러 로그를 붙여 한 번 더 묻는다 (설계 §9, 재시도 1회) */
export function retryPrompt(previousFiles: FileEntry[], buildLog: string): string {
  const listing = listFiles(previousFiles);
  return `직전에 만든 파일셋이 빌드에 실패했다. 에러를 읽고 고친 파일셋 전체를 다시 내놔라.

[빌드 에러]
${buildLog}

[직전 파일셋]
${listing}`;
}
