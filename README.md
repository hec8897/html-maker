# html-maker

자연어 요청으로 랜딩페이지·이메일 HTML을 만드는 사내 도구. 팀별로 도커 컨테이너 하나씩 띄워 쓴다.

- 설계: `docs/superpowers/specs/2026-08-16-html-maker-design.md`
- 프론트 프로토타입 범위: `docs/superpowers/specs/2026-08-17-frontend-prototype-handoff.md`
- 디자인 원본: `docs/design/`

현재 상태는 **프론트 목업**이다. 백엔드·LLM·스토리지는 아직 없고, 데이터는 `src/mocks/`에서 온다.

```bash
pnpm dev        # http://localhost:3000 → /new 로 리다이렉트
```

상단 "QA · 상태 전환" 바로 화면과 상태를 전환한다. 시나리오는 쿼리 파라미터라서 URL로 공유된다.

| 화면 | 시나리오 |
|---|---|
| `/new` | `?mock=no-presets` · `invalid` · `submitting` |
| `/p/1`, `/p/2` | (쿼리 없음) **실제 변환 산출물**. 좌측 프로젝트 목록에서 전환 |
| `/p/[id]` | `?mock=lifecycle`(진행 재생) · `generating` · `building` · `uploading` · `ready` · `failed` · `empty-history` · `long-history` · `source5` · `source50` · `email` |
| `/v/[versionId]` | (없음=ready) · `failed` · `notfound` |
| `/api/preview/{1,2}/index.html` | 산출물을 iframe 없이 그대로 열기 |

`?mock=lifecycle`은 생성 중 → 빌드 중 → 업로드 중 → 완료를 8초에 걸쳐 재생한다. 폴링 UI가 도는지 확인하는 용도이며, 그 타이머 `useEffect`가 나중에 1초 폴링으로 교체될 자리다.

---

## 스택

| 항목 | 결정 | 비고 |
|---|---|---|
| 앱 | Next.js App Router 단일 앱 | 백/프 분리 없음. `src/core/`가 경계이고 route handler는 얇은 껍데기 |
| 스타일 | Tailwind v4 | 팔레트는 `globals.css`의 `@theme` 토큰 |
| 서버 상태 | TanStack Query | 폴링·캐시. 아직 미설치 |
| 클라이언트 상태 | Zustand | **화면 간 공유 상태가 생길 때만.** 지금은 필요 없다 |
| LLM | Bedrock 기본 (`LLM_PROVIDER=bedrock`) | Anthropic 직접 API도 지원. 생성자 분기 한 곳 |
| DB | SQLite 파일 + 볼륨 1개 | Node 24의 `node:sqlite` 또는 better-sqlite3, WAL |
| 스토리지 | S3 (AWS 계정에 버킷 1개) | 로컬 개발은 MinIO compose profile |
| 배포 | EC2 하나에 docker compose | ECS/EKS는 필요해질 때까지 안 씀 |

## 개발 방향

목업(UI 셸)이 먼저 나왔으므로, 남은 일은 **아래에서 위로 실체를 채우고 마지막에 목업을 걷어내는** 순서다.
리스크는 전부 1단계에 있다 — LLM이 뱉은 코드를 실제로 빌드해서 산출물이 나오는지가 이 프로젝트의 유일한 미검증 가정이다.

### 1단계 · `core/` 파이프라인 (CLI, LLM 없이)

`src/core/`를 만들고 CLI로 돌린다. 웹도 LLM도 붙이지 않는다.

- `validate.ts` — 파일셋 스키마, 필수 파일, `../`·절대경로 거부, 허용 목록 밖 의존성 거부
- `build/landing.ts` — `templates/landing/` 스캐폴드 복사 → `src/` 덮어쓰기 → vite build → `dist/`
- 입력은 손으로 만든 파일셋 JSON 픽스처. 출력은 로컬 디렉터리

**완료 기준**: 고정 픽스처가 초 단위로 빌드되고, 경로 탈출·금지 의존성 픽스처가 검증 단계에서 막힌다. 비루트 실행·타임아웃·메모리 상한이 실제로 걸린다.

**측정 결과 (2026-08-18, `node scripts/build-fixture.mts`)**

| 파일 수 | 준비(복사+링크) | 빌드 | 합계 | dist |
|---|---|---|---|---|
| 5개 | 4ms | 224ms | 229ms | 195KB |
| 50개 | 8ms | 132ms | 140ms | 208KB |

`node_modules`를 복사하지 않고 심볼릭 링크로 공유해서 준비 단계가 5ms에 끝난다. 이 실측이 설계에 남긴 것:

- **진행 표시 3단계는 과하다.** 빌드는 0.2초라 사실상 보이지 않고, 실제 대기는 전부 LLM 생성이다. 4단계에서 "생성 중" 하나로 줄인다
- **빌드 타임아웃 90초는 과하다.** 10초로 줄여도 충분하고, 짧을수록 무한 루프성 코드를 빨리 끊는다
- **빌드 성공 ≠ 화면이 뜬다.** vite는 esbuild로 타입만 벗겨내므로 타입 에러를 잡지 않는다. 산출물을 헤드리스 브라우저로 열어 `#root`가 비어있지 않은지 보는 렌더 검증 단계가 필요하다 (미구현)

### 2단계 · LLM 연결 — 완료

`.env.local`에 `OPENAI_API_KEY` / `OPENAI_MODEL`을 채우면 동작한다. CLI와 UI 두 경로 모두 열려 있다.

```bash
# CLI
node --env-file-if-exists=.env.local scripts/generate.mts "커피 정기배송 랜딩페이지"
# UI
pnpm dev  →  /new 에서 입력 → 생성하기
```

OpenAI Responses API + `text.format.json_schema`(`strict: true`)로 파일셋을 강제한다. 스키마가 보장되므로 파싱 재시도 루프가 없다.

**실측**

| | 시간 |
|---|---|
| LLM 생성 | 70~110초 (출력 6천 토큰 내외) |
| 빌드 | 0.25초 |

- **진행 표시는 "생성 중" 하나로 충분하다.** 1초 폴링이 거친 상태가 실제로 하나뿐이었다 — 빌드가 0.25초라 폴링에 걸리지도 않는다
- **LLM 타임아웃을 240초로 올렸다.** 설계의 120초는 단순한 요청(110초)에도 위험했다
- 재시도 경로(빌드 실패 → 에러 붙여 1회 재요청)는 아직 실제로 밟아보지 않았다

### 2단계 참고 · 원래 계획

- `llm.ts` — 프로바이더 분기, structured output(`output_config.format`)으로 파일셋 JSON 강제
- `prompt.ts` — kind 규칙 + 토큰 프리셋 + 에셋 URL + few-shot 스니펫 + 직전 버전 + 이력
- 빌드 실패 시 에러 로그를 붙여 **1회 재시도**

**완료 기준**: 프롬프트 한 줄로 빌드되는 랜딩이 나온다. 재시도 성공률을 기록해둔다(에이전트 루프 도입 판단 근거).

### 3단계 · 저장과 API

- `db.ts` — 설계 §6 스키마. 부팅 시 남은 `generating`/`building` 행을 `failed`로 정리
- `storage.ts` — S3 호환 put/presign. `S3_ENDPOINT` 있으면 `forcePathStyle`, 자격증명은 env에서만
- route handler — `POST /api/generate`는 versionId만 즉시 반환하고 작업은 백그라운드

**완료 기준**: 핸드오프 문서 §4의 엔드포인트가 실제 데이터를 반환한다.

### 4단계 · 목업 걷어내기

- `src/mocks/` 삭제, TanStack Query로 교체. `ProjectScreen`의 타이머 `useEffect` → `GET /api/versions/{id}` 1초 폴링, `ready`/`failed`에서 중단
- 미리보기 iframe: `srcDoc` → 스토리지 presigned URL
- QA 시나리오 쿼리는 남겨도 되고 지워도 된다 — 남기면 목 데이터 없이도 상태 확인이 안 되므로, 실제로는 이때 함께 사라진다

**완료 기준**: 목업 삭제 diff가 `src/mocks/` 제거 + import 교체로 끝난다. 화면 코드는 거의 그대로다.

### 5단계 · 이메일 kind

`build/email.ts` — 생성 TSX를 esbuild로 번들 → import → React Email `render()` → 인라인 스타일 HTML + text 폴백. 샌드박스 규칙은 랜딩과 동일하게 적용한다.

**완료 기준**: 고정 입력의 출력에 인라인 스타일과 테이블 레이아웃이 있다.

### 6단계 · 배포

멀티스테이지 Dockerfile + compose. 랜딩 스캐폴드의 `node_modules`를 이미지에 굽는다. 사전 준비: Bedrock 모델 액세스 승인, S3 버킷 + 앱 전용 IAM 유저.

## 다음 단계에서 지켜야 할 계약

- **`src/types.ts`가 기준이다.** 핸드오프 문서 §6/§4에서 온 형태이고, 백엔드를 붙일 때 화면 쪽을 고치지 않으려면 이 타입을 서버가 맞춰야 한다
- **`core/`는 `next/*`를 import하지 않는다.** CLI가 필요해지면 `src/cli.ts` 한 파일이 `generate.ts`를 부르면 된다
- **상태는 5개뿐이다** — `generating` / `building` / `uploading` / `ready` / `failed`. 늘리면 UI 분기가 전부 늘어난다
- **실패한 버전을 조용히 버리지 않는다.** `error_log`와 소스를 남겨 사용자가 다음 프롬프트를 고칠 수 있게 한다

## 아직 넣지 않는 것

인증, `/`(프로젝트 목록)·`/settings`, Figma 직접 연동, 코드 에디터(Monaco), 에이전트 루프 생성, 이메일 클라이언트별 프리뷰, 이메일 발송, 모바일 레이아웃, 큐·워커 분리.

각 항목을 넣을 시점은 설계 문서 §13에 있다.
