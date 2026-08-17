# html-maker 설계

작성일: 2026-08-16

## 1. 목적

LLM에게 자연어로 요청해서 **랜딩페이지**와 **이메일 HTML**을 만들고, 결과물을 스토리지에 올려 팀원에게 링크로 공유하는 사내 도구. 팀별로 도커 컨테이너 하나씩 띄워 쓴다.

## 2. 확정된 결정


| 항목              | 결정                                                     |
| --------------- | ------------------------------------------------------ |
| 사용자 / 입구        | 웹 UI 우선(비개발자 포함), CLI는 나중                              |
| 랜딩 산출물          | React 소스(.tsx) + 빌드된 정적 dist 둘 다                       |
| 이메일 산출물         | React Email로 작성 → 렌더된 호환 HTML                          |
| 저장              | 산출물은 S3 호환 스토리지, 결과는 view 페이지 + 공유 링크                  |
| 수정 방식           | 대화형 반복 수정, 매 턴이 새 버전(이력 보존)                            |
| 디자인 시스템         | 토큰 1회 추출 → 팀 프리셋으로 저장 → 프롬프트 주입. 자동 동기화 없음             |
| 에셋              | 업로드 → 스토리지 → 절대경로 URL을 프롬프트에 목록으로 주입                   |
| 생성 전략           | LLM 1콜이 파일셋 전체 반환 → 빌드 → 실패 시 에러 붙여 1회 재시도 (A안)        |
| 메타 저장           | SQLite 파일 + 도커 볼륨 1개                                   |
| 인증              | v1 없음. 사내망/VPN 전제. 경계만 남기고 나중에 올림                      |
| Figma (F-1)     | v1은 토큰 JSON 업로드/붙여넣기만. Figma REST 직접 연동은 §8 어댑터 뒤로 미룸  |
| LLM 프로바이더 (F-2) | `LLM_PROVIDER` 환경변수로 선택. 기본값 `bedrock`(가진 자격증명이 AWS뿐), `anthropic`도 지원 |
| 스토리지 (F-3)      | 같은 AWS 계정에 S3 버킷 1개 신규 생성. 로컬 개발은 MinIO profile로 AWS 없이 |


`LLM_PROVIDER` 구현은 클라이언트 생성자 분기 한 곳이면 끝난다 — `@anthropic-ai/sdk`의 `Anthropic`과 `@anthropic-ai/bedrock-sdk`의 `AnthropicBedrockMantle`은 패키지가 다르지만 `messages.create` 표면이 같고, 파일셋 JSON을 강제하는 structured output(`output_config.format`)도 양쪽 다 지원한다. Bedrock 쪽만 모델 ID에 `anthropic.` 접두사가 붙는다.

## 3. 접근 방식과 그 이유

LLM 1콜로 파일셋 전체를 받고, 빌드가 깨지면 에러를 붙여 한 번 다시 물어본다. 에이전트 루프(툴을 주고 스스로 고치게 함)는 채택하지 않았다 — 재시도 1회가 이미 그 축소판이고, 루프는 비용·지연·비결정성이 모두 올라가는 별도 서브시스템이 된다. A안이 실제로 부족하다고 측정된 뒤에 올린다.

품질 안정성은 코드가 아니라 프롬프트로 얻는다: 검증된 섹션 스니펫(히어로/피처/CTA/푸터)을 few-shot으로 넣는다. 템플릿 슬롯 채우기 방식의 이득을 코드 0줄로 가져오는 쪽이다.

## 4. 구조

단일 Next.js(App Router) 앱. 안에서 계층만 나눈다.

```
src/
  core/                 # 프레임워크 무의존 순수 TS. 여기서 next/* 를 import 하지 않는다
    prompt.ts           # 프롬프트 조립 (kind별 규칙 + 토큰 + 에셋 + few-shot + 이력)
    llm.ts              # 프로바이더 어댑터, structured output 강제
    validate.ts         # 파일셋 스키마/필수파일/금지패턴 검증
    build/landing.ts    # 스캐폴드 복사 → src 덮어쓰기 → vite build → dist
    build/email.ts      # 생성 JSX를 esbuild로 번들 → import → render → html + text
    snippets/           # few-shot용 검증된 섹션 스니펫 (히어로/피처/CTA/푸터, kind별)
    storage.ts          # S3 호환 put/get/list (presign)
    db.ts               # SQLite 스키마 + 쿼리
    generate.ts         # 파이프라인 오케스트레이션 (위 조각들을 순서대로)
  app/                  # 라우트 + UI
templates/landing/      # 사전 스캐폴드 (package.json, node_modules, vite/tailwind 설정)
```

`core`는 프레임워크에 의존하지 않으므로, CLI가 필요해지면 `src/cli.ts` 한 파일이 `generate.ts`를 그대로 부르면 된다. 이걸 위해 pnpm workspace를 지금 만들지는 않는다 — 앱이 하나뿐일 때 워크스페이스는 순수 오버헤드다. 두 번째 앱이 생기면 그때 쪼갠다.

## 5. 생성 파이프라인

```
요청(prompt, kind, presetId, assetIds, projectId?)
  ↓ 프롬프트 조립 — system(kind 규칙) + 토큰 프리셋 + 에셋 URL 목록
                   + few-shot 스니펫 + 직전 버전 파일셋 + 대화 이력
  ↓ LLM 1콜 → { files: [{path, content}], summary } (JSON 스키마 강제)
  ↓ 검증 — 스키마, 필수 파일 존재, 경로 탈출(../) 금지, 새 의존성 추가 금지
  ↓ 빌드 (샌드박스)
      landing: 스캐폴드 복사 → src/ 덮어쓰기 → vite build → dist/
      email:   render() → index.html + text 폴백
  ↓ 실패하면 에러 로그를 프롬프트에 붙여 1회 재시도 → 또 실패하면 소스+로그를 저장하고 사용자에게 노출
  ↓ 업로드 — projects/{projectId}/v{n}/  (dist/, src/)
  ↓ 메타 기록 — versions, messages
  ↓ 반환 — /p/{projectId} (최신), /v/{versionId} (공유 링크)
```

**이메일도 컴파일 단계가 필요하다.** LLM은 TSX를 쓰지만 `render()`는 실제 컴포넌트를 받는다. 생성된 파일을 esbuild로 한 번 번들해서 import한 뒤 렌더한다 — 랜딩의 vite 빌드와 다른 경로지만 둘 다 "생성 코드를 실행한다"는 점은 같고, 따라서 §10의 샌드박스 규칙이 양쪽에 동일하게 적용된다.

**빌드는 매번 npm install 하지 않는다.** 이미지 안에 `templates/landing/`을 의존성까지 설치해 넣어두고, 생성 시 복사한 뒤 `src/`만 덮어쓴다. 빌드 시간이 분 단위에서 초 단위로 떨어진다. 대가로 LLM은 새 의존성을 못 쓴다 — 허용 목록(react, react-dom, tailwind + 프리셋)을 프롬프트에 명시하고 검증 단계에서 막는다.

**진행 상황은 폴링으로 보여준다** (1초 간격, `GET /api/versions/{id}`). 파일셋 JSON은 전체를 받아야 빌드할 수 있어서 토큰 스트리밍의 이득이 없다. 사용자에게 필요한 건 "생성중 → 빌드중 → 업로드중" 단계 표시뿐이다.

## 6. 데이터 모델 (SQLite)

```sql
projects (id, name, kind, preset_id, created_at, updated_at)
versions (id, project_id, n, status, storage_prefix, summary, error_log, created_at)
messages (id, project_id, version_id, role, content, created_at)
assets   (id, project_id, filename, mime, size, storage_key, created_at)
presets  (id, name, source, tokens_json, created_at, updated_at)
```

- `kind`: `landing` | `email`
- `status`: `generating` | `building` | `uploading` | `ready` | `failed`
- `assets.project_id`는 nullable — 팀 공용 에셋(로고 등)과 프로젝트 전용을 같은 테이블로 처리
- `presets`는 팀 전역
- 실패한 버전도 행으로 남긴다. `error_log`가 있으면 UI가 그걸 보여준다

## 7. 화면


| 경로               | 내용                                                                     |
| ---------------- | ---------------------------------------------------------------------- |
| `/`              | 프로젝트 목록, 새로 만들기                                                        |
| `/new`           | kind 선택, 프리셋 선택, 첫 프롬프트                                                |
| `/p/[id]`        | 좌: 대화 이력 + 입력창 / 우: 미리보기 iframe / 상단: 버전 셀렉터, 공유링크 복사, zip 다운로드, 소스 보기 |
| `/v/[versionId]` | **공유용.** 미리보기만. 대화·수정 UI 없음                                            |
| `/settings`      | 프리셋 관리, 공용 에셋 업로드                                                      |


미리보기는 스토리지 URL을 iframe으로 띄운다. 이메일은 데스크톱/모바일 폭 토글만 준다 — 실제 이메일 클라이언트별 렌더링 확인(Litmus 류)은 v1 범위 밖이다.

## 8. 디자인 토큰

정규화된 중간 형태를 하나 정하고, 입력 경로를 어댑터로 둔다.

```ts
type Tokens = {
  colors: Record<string, string>
  typography: Record<string, { family: string; size: string; weight: number; lineHeight: string }>
  spacing: Record<string, string>
  radius: Record<string, string>
}
```

- **v1 입력 경로**: JSON 업로드/붙여넣기. Figma Dev Mode나 Tokens Studio에서 export한 걸 그대로 받는다. 구현량이 거의 없고 플랜 제약이 없다.
- **Figma 직접 연동**: v1 제외. 같은 `Tokens`를 반환하는 두 번째 어댑터로 나중에 붙인다(Local Variables 엔드포인트가 Enterprise 전용이라 플랜 확인이 선행 조건).
- 저장된 `Tokens`는 (a) 프롬프트에 JSON으로 주입, (b) 랜딩 스캐폴드의 tailwind preset으로 변환, 두 곳에서 쓴다.
- 갱신은 UI의 리프레시 버튼. 자동 동기화 없음 — 디자인이 바뀔 때마다 지난 산출물이 조용히 달라지는 게 더 나쁘다.

## 9. 에러 처리


| 실패 지점      | 처리                                         |
| ---------- | ------------------------------------------ |
| LLM 스키마 위반 | 1회 재시도 → 실패 시 `failed` + 원문 노출             |
| 빌드 실패      | 에러 로그 붙여 1회 재시도 → 실패 시 소스와 로그를 업로드하고 노출    |
| 스토리지 실패    | `failed` + 재시도 버튼. 생성된 파일셋은 DB에 남겨 재업로드 가능 |
| 타임아웃       | LLM 120초, 빌드 90초. 초과 시 `failed`            |


부분 실패한 버전도 절대 조용히 버리지 않는다. 사용자가 뭐가 어떻게 깨졌는지 볼 수 있어야 다음 프롬프트를 고칠 수 있다.

## 10. 샌드박스와 신뢰 경계

**LLM이 생성한 코드를 빌드/렌더하는 것은 임의 코드 실행이다.** 사내 도구이고 컨테이너로 격리되지만, 최소한은 지킨다.

- 컨테이너 내 비루트 유저로 빌드 실행
- 빌드 프로세스 타임아웃(90초) + 메모리 상한
- 생성 파일 경로 검증: `../` 및 절대경로 거부, 스캐폴드 밖으로 못 나감
- 업로드는 서버가 정한 prefix로만. 경로를 LLM 출력에서 받지 않는다
- 에셋 업로드: MIME 화이트리스트(이미지만), 크기 상한

## 11. 테스트


| 대상      | 방법                                     |
| ------- | -------------------------------------- |
| 프롬프트 조립 | 단위 — 토큰/에셋/이력이 실제로 들어갔는지               |
| 파일셋 검증기 | 단위 — 경로 탈출, 필수 파일 누락, 금지 의존성           |
| 이메일 렌더  | 단위 — 고정 입력의 출력에 인라인 스타일과 테이블 레이아웃이 있는지 |
| 랜딩 빌드   | 통합 — 고정 파일셋이 빌드 성공하는지 (느림, CI에서만)      |
| LLM 호출  | 녹화된 응답 픽스처로 모킹. 실제 호출은 테스트에서 안 함       |


## 12. 배포

멀티스테이지 Dockerfile 하나 + `docker-compose.yml`. 랜딩 스캐폴드의 node_modules를 이미지에 굽는다.

```yaml
# 팀 세팅은 .env 하나 채우는 것으로 끝나야 한다
services:
  app:
    image: html-maker
    env_file: .env
    volumes: [ "./data:/data" ]   # sqlite
    ports: [ "3000:3000" ]
  minio:                          # 로컬 개발용. 운영은 사내 S3
    profiles: [ "local-storage" ]
```

환경변수: `LLM_PROVIDER`, `ANTHROPIC_API_KEY` 또는 AWS 자격증명, `S3_ENDPOINT` / `S3_BUCKET` / 키·시크릿, `PUBLIC_BASE_URL`, `FIGMA_TOKEN`(옵션).

MinIO를 compose profile로 넣어두면 팀이 버킷 없이도 `docker compose --profile local-storage up`으로 바로 돌려볼 수 있다. 세팅 편의성이 여기서 대부분 결정된다.

## 13. v1 범위

**포함**: 랜딩/이메일 생성, 대화형 반복 수정, 버전 이력, 스토리지 업로드 + 공유 링크, 에셋 업로드, 토큰 프리셋(JSON), 도커 컴포즈.

**제외** (필요해지면 그때):


| 제외 항목          | 넣을 시점                              |
| -------------- | ---------------------------------- |
| 인증 / 멀티테넌시     | 사내망 밖에 노출해야 할 때                    |
| CLI            | 개발자가 실제로 요청할 때. `core` 경계 덕에 파일 하나 |
| Figma 직접 연동    | Enterprise 플랜 확인 후 (§8 어댑터)        |
| 코드 에디터(Monaco) | 대화형 수정으로 마지막 5%가 안 맞는다고 확인된 뒤      |
| 에이전트 루프 생성     | 1회 재시도의 성공률을 측정한 뒤                 |
| 이메일 클라이언트 프리뷰  | 실제로 깨져서 물린 뒤                       |
| 이메일 발송         | 이 도구의 일이 아니다. 산출물을 기존 발송 도구에 넘긴다   |


