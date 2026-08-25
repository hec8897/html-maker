# html-maker

자연어 요청으로 랜딩페이지·이메일 HTML을 만드는 사내 도구. 팀별로 도커 컨테이너 하나씩 띄워 쓴다.

- 설계: `docs/superpowers/specs/2026-08-16-html-maker-design.md`
- 프론트 프로토타입 범위: `docs/superpowers/specs/2026-08-17-frontend-prototype-handoff.md`
- 디자인 원본: `docs/design/`

## 현재 상태 (2026-08-25)

**프롬프트를 넣으면 랜딩페이지가 나오고, 대화로 고칠 수 있다.** `/new`에 한국어로 적으면 70~140초 후 미리보기에 뜨고, 좌측 대화창에 수정 요청을 보내면 v2가 쌓인다. 서버를 재시작해도 남는다.

되는 것: 생성(OpenAI) → 파일셋 검증 → 빌드(vite) → 로컬 디스크 저장 → SQLite에 이력·소스 → iframe 미리보기 → 대화형 수정(바뀐 파일만 재생성) → 소스 보기.
안 되는 것: 공유 링크·zip, 이메일 kind, S3 업로드, 인증, 렌더 검증.

수정 요청은 **바뀐 파일만** 받아 직전 파일셋에 병합한다. 섹션 하나 = 파일 하나를 프롬프트로 강제하는 이유가 이것이다 — 전체 재생성은 출력 토큰과 시간을 그만큼 더 쓴다. 병합이라 파일 삭제·이름변경은 표현할 수 없다.

## 세팅

```bash
pnpm install
cd templates/landing && pnpm install && cd -   # 스캐폴드 의존성 — 빼먹으면 빌드가 깨진다
```

`.env.local`에 두 줄:

```
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-5.5
```

```bash
pnpm dev        # http://localhost:3000 → /new
```

DB(`.work/html-maker.db`)와 산출물(`.work/versions/`)은 첫 실행 때 자동 생성된다. 스키마는 `create table if not exists`라 별도 마이그레이션 명령이 없다. `.work/`는 gitignore 대상 — 런타임 데이터다.

## 사용법

| 방법 | 명령 |
|---|---|
| UI | `/new` → 프롬프트 입력 → 생성하기 |
| CLI | `node --env-file-if-exists=.env.local scripts/generate.mts "커피 정기배송 랜딩페이지"` |
| 빌드만 측정 | `node scripts/build-fixture.mts` |

상단 "QA · 상태 전환" 바로 화면과 목 상태를 전환한다. 시나리오는 쿼리 파라미터라서 URL로 공유된다.

| 경로 | 내용 |
|---|---|
| `/p/{projectId}` | 실제 생성물. 좌측 목록에서 전환 |
| `/p/1`, `/p/2`, `/p/gen` | 고정 예시(디자인·빌드 확인용). `gen`은 CLI가 마지막에 만든 것 |
| `/p/[id]?mock=…` | 목 상태: `lifecycle` · `generating` · `building` · `uploading` · `ready` · `failed` · `empty-history` · `long-history` · `source5` · `source50` · `email` |
| `/new?mock=…` | `no-presets` · `invalid` · `submitting` |
| `/v/[versionId]?mock=…` | (없음=ready) · `failed` · `notfound` |
| `/api/preview/{key}/index.html` | 산출물을 iframe 없이 열기 |

`?mock=`이 붙으면 DB를 보지 않는다 — 디자인 확인 경로는 실데이터와 분리돼 있다.

## 구조

```
src/
  core/                    프레임워크 무의존. next/* 를 import 하지 않는다
    llm.ts                 OpenAI Responses API, json_schema 로 파일셋 강제
    prompt.ts              스캐폴드 제약 + 섹션 분리 규칙 + 수정/재시도 프롬프트
    generate.ts            생성 → 병합 → 빌드 → 실패 시 1회 재시도
    jobs.ts                프로젝트/버전 생성 + 백그라운드 실행 + 임시 디렉터리 정리
    db.ts                  node:sqlite (내장, 의존성 없음), WAL
    build/landing.ts       validateFiles(신뢰 경계) → 스캐폴드 복사 + 링크 → vite build
    build/fixtures.ts      고정 예시 2개 + 깨진 픽스처
  app/api/generate         POST → { projectId, versionId } 즉시 반환
  app/api/versions/[id]    폴링 대상
  app/api/preview/[...]    산출물 서빙 (S3로 대체될 자리)
  instrumentation.ts       서버 시작 시 한 번: 중단된 작업 정리
templates/landing/         변환 기준 스캐폴드 (React 19 + vite + Tailwind v4)
scripts/                   CLI (.mts — Node 가 직접 실행)
```

## 스택

| 항목 | 현재 | 비고 |
|---|---|---|
| 앱 | Next.js 16 App Router 단일 앱 | 백/프 분리 없음. `core/`가 경계 |
| 스타일 | Tailwind v4 | 팔레트는 `globals.css`의 `@theme` |
| LLM | **OpenAI** (`LLM_PROVIDER=openai`) | 설계의 Bedrock/Anthropic은 `llm.ts`에 분기 추가하면 된다 |
| DB | **SQLite** (`node:sqlite`) | 의존성 없음. 개발은 `.work/`, 운영은 볼륨 |
| 산출물 | **로컬 디스크** (`.work/versions/`) | S3는 6단계 |
| 서버 상태 | `setInterval` 폴링 | TanStack Query로 교체 예정 |
| 클라이언트 상태 | 없음 | Zustand는 화면 간 공유 상태가 생길 때만 |
| 배포 | 미구현 | EC2 하나 + docker compose 예정 |

## 실측

| | 값 | 출처 |
|---|---|---|
| 빌드 (파일 5개) | 229ms | `scripts/build-fixture.mts` |
| 빌드 (파일 50개) | 140ms | 같음 |
| 준비(복사+링크) | 4~8ms | `node_modules`를 복사하지 않고 링크한다 |
| LLM 생성 | 70~140초 | 출력 6천 토큰 내외 |
| dist 크기 | 약 200~450KB | 대부분 React 런타임 |

이 실측이 설계를 바꾼 지점:

- **진행 표시 3단계는 불필요하다.** 빌드가 전체의 0.3%라 1초 폴링에 걸리지도 않는다. 실제 관측된 상태는 "생성 중" 하나뿐이었다
- **LLM 타임아웃을 120초 → 240초로 올렸다.** 단순한 요청이 이미 110초를 썼다
- **빌드 타임아웃 90초는 과하다.** 10초로 줄여도 300배 여유다 (아직 안 줄임)

## 지금 알려진 구멍

위쪽이 급하다.

1. **프로젝트 이름이 프롬프트 앞 24자다.** 줄바꿈까지 들어가 목록에서 깨져 보인다. LLM 스키마에 `title`을 추가하는 게 낫다
2. **렌더 검증이 없다.** vite는 타입을 검사하지 않아 빌드 성공이 화면이 뜬다는 보장이 아니다. 산출물을 헤드리스로 열어 `#root`가 비었는지 보는 0.5초 검사
3. **산출물 `index.html`이 빈 껍데기다.** 내용이 전부 JS 안에 있어 JS 없이는 안 보이고, `<title>`이 `landing` 고정이며 첫 화면에 418KB를 받는다. 랜딩·이메일 용도로는 prerender를 고려할 만하다
4. **비루트·메모리 상한이 없다.** 설계 §10 요구사항 중 타임아웃·경로 검증·파일셋 검증만 걸려 있다
5. **파일 삭제·이름변경을 표현할 수 없다.** 수정은 병합이라 파일이 늘기만 한다. 필요해지면 스키마에 삭제 목록을 추가한다
6. 재시도 경로(빌드 실패 → 1회 재요청)를 실제로 밟아본 적이 없다
7. 절감 효과를 아직 실측하지 않았다. 시도별 소요시간·토큰이 서버 로그에 찍힌다 (`[v-xxx] 42s out=1200 in=8000 build=ok`)
8. `uploading` 상태는 S3가 없어 건너뛴다. 공유 링크·zip 다운로드는 토스트만 뜬다
9. 미리보기 라우트가 고정 예시를 빌드한 임시 디렉터리를 프로세스가 살아 있는 동안 붙잡는다 (예시 2개뿐이라 방치)

메운 구멍: 소스 저장(`files_json`)·마이그레이션·파일셋 검증·스캐폴드 의존성 가드·임시 디렉터리 정리.

## 다음 작업

프로젝트 이름(구멍 1)과 렌더 검증(구멍 2)이 사용자 눈에 바로 보이는 것들이다. 그 뒤 4단계로 넘어가도 된다.

## 남은 단계

- **4단계 · 목업 걷어내기** — `src/mocks/` 삭제, TanStack Query 도입, 진행 표시를 "생성 중" 하나로
- **5단계 · 이메일 kind** — 생성 TSX를 esbuild로 번들 → React Email `render()` → 인라인 스타일 HTML + text 폴백
- **6단계 · 배포** — 멀티스테이지 Dockerfile + compose, 스캐폴드 `node_modules`를 이미지에 굽는다. S3 버킷 + 앱 전용 IAM 유저, 비루트 실행

## 지켜야 할 계약

- **`src/types.ts`가 기준이다.** 서버가 이 타입을 맞춰야 화면을 고치지 않는다
- **`core/`는 `next/*`를 import하지 않는다.** CLI가 같은 코드를 부른다
- **상태는 5개뿐이다** — `generating` / `building` / `uploading` / `ready` / `failed`
- **실패한 버전을 조용히 버리지 않는다.** `error_log`를 남겨 사용자가 다음 프롬프트를 고칠 수 있게 한다
- **LLM 이 쓸 수 있는 곳은 `src/` 아래 `.ts`/`.tsx` 뿐이다.** `validateFiles`가 신뢰 경계다 — vite 빌드는 임의 코드 실행이라 프롬프트의 부탁으로는 부족하다. 검증 실패는 빌드 실패로 돌려서 재시도 프롬프트에 태운다
- **`node scripts/check.mts`는 LLM 없이 돈다.** core 를 고쳤으면 이걸 먼저 돌려라
- **부팅 정리는 `instrumentation.ts`에서만 한다.** 모듈 초기화에 두면 Next가 모듈을 다시 평가할 때 돌아서 진행 중인 작업을 죽인다 (실제로 겪은 버그)

## 아직 넣지 않는 것

인증, `/`(프로젝트 목록 페이지)·`/settings`, 디자인 토큰 프리셋, 에셋 업로드, Figma 연동, 코드 에디터(Monaco), 에이전트 루프 생성, 이메일 클라이언트별 프리뷰, 이메일 발송, 모바일 레이아웃, 큐·워커 분리.

각 항목을 넣을 시점은 설계 문서 §13에 있다.
