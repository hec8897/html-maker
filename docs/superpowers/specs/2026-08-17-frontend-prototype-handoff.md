# html-maker 프론트 프로토타입 핸드오프

작성일: 2026-08-17
전제 문서: `2026-08-16-html-maker-design.md`

## 1. 목적과 범위

백엔드(`core/`) 없이 **UI만 먼저 만든다.** API는 모킹하고, 데이터 형태는 실제 계약(§4)을 그대로 쓴다 — 그래야 나중에 모킹만 떼면 붙는다.

**포함**: `/new`, `/p/[id]`, `/v/[versionId]` 세 화면과 그 안의 모든 상태.
**제외**: `/`(프로젝트 목록), `/settings`(프리셋·에셋 관리). 세 화면이 끝난 뒤에 추가.

## 2. 화면과 상태

디자인에서 가장 자주 빠지는 게 상태다. 화면당 아래 상태를 **전부** 받아야 한다.

### `/new` — 새 프로젝트

| 상태 | 내용 |
|---|---|
| 기본 | kind 선택(landing / email), 프리셋 셀렉트, 프롬프트 입력(멀티라인), 에셋 첨부, 생성 버튼 |
| 프리셋 없음 | 셀렉트가 빈 상태 — "프리셋을 먼저 등록" 안내 |
| 검증 실패 | 프롬프트 미입력 상태의 버튼/에러 표기 |
| 제출 중 | 버튼 비활성 + 스피너 |

### `/p/[id]` — 작업 화면

레이아웃: 좌측 대화 이력 + 입력창 / 우측 미리보기 iframe / 상단 바(버전 셀렉터, 공유링크 복사, zip 다운로드, 소스 보기).

| 상태 | 내용 |
|---|---|
| `generating` | 우측 미리보기 영역에 진행 표시 "생성 중" |
| `building` | 같은 자리 "빌드 중" |
| `uploading` | 같은 자리 "업로드 중" |
| `ready` | iframe에 결과 렌더 + 상단 바 전체 활성 |
| `failed` | 에러 로그 표시 영역(스크롤 가능, 긴 스택트레이스 전제) + 다시 시도 버튼 |
| 이력 비어있음 | 첫 진입 직후 |
| 이력 긴 경우 | 20턴 이상 스크롤 |
| 소스 보기 | 파일 트리 + 코드 뷰 (읽기 전용). 파일 5개/50개 두 경우 |
| email kind | 미리보기에 데스크톱/모바일 폭 토글 |

진행 3단계는 **순차 표시**이고 되돌아가지 않는다. 실패는 어느 단계에서든 발생한다.

### `/v/[versionId]` — 공유용

미리보기만. 대화·입력·수정 UI 없음. 상태는 `ready` / `failed` / 없는 버전(404) 세 개.

## 3. 디자인 소스에 요청할 것

1. **토큰 JSON** — 아래 형태로. 이건 프로토타입 스타일링에도 쓰고, 나중에 프리셋 기능의 입력 형식과 동일하다.

```ts
type Tokens = {
  colors: Record<string, string>
  typography: Record<string, { family: string; size: string; weight: number; lineHeight: string }>
  spacing: Record<string, string>
  radius: Record<string, string>
}
```

2. **화면당 상태 전부** (§2 표의 행 단위). 기본 상태만 오면 진행 표시·에러·빈 상태를 임의로 만들게 된다.
3. **반응형 기준** — 데스크톱 우선. 최소 지원 폭 하나만 정해준다(예: 1280 / 1024). 모바일은 프로토타입 제외.
4. **긴 콘텐츠 규칙** — 에러 로그, 코드 뷰, 20턴 대화에서 스크롤·말줄임 처리.
5. **에셋** — 아이콘, 로고. SVG 선호.

## 4. 데이터 계약

UI가 코딩할 대상. 필드는 설계 문서 §6에서 그대로 왔다 — 임의로 바꾸지 않는다.

```ts
type Kind = 'landing' | 'email'
type Status = 'generating' | 'building' | 'uploading' | 'ready' | 'failed'

type Project = { id: string; name: string; kind: Kind; presetId: string | null }
type Version = {
  id: string; projectId: string; n: number
  status: Status
  storagePrefix: string | null   // ready 이전엔 null
  summary: string | null
  errorLog: string | null        // failed일 때만 채워짐
  createdAt: string
}
type Message = { id: string; role: 'user' | 'assistant'; content: string; versionId: string | null }
type Preset = { id: string; name: string }
type FileEntry = { path: string; content: string }   // 소스 보기용
```

엔드포인트(모킹 대상):

| 호출 | 반환 |
|---|---|
| `POST /api/generate` | `{ versionId }` — 즉시 반환, 작업은 백그라운드 |
| `GET /api/versions/{id}` | `Version` — **1초 간격 폴링**. `ready`/`failed`면 폴링 중단 |
| `GET /api/projects/{id}` | `{ project, versions: Version[], messages: Message[] }` |
| `GET /api/versions/{id}/files` | `FileEntry[]` — 소스 보기 |
| `GET /api/presets` | `Preset[]` |

미리보기 iframe의 `src`는 스토리지 presigned URL이다. 프로토타입에서는 로컬 정적 HTML 하나를 가리켜 둔다.

## 5. 모킹 방식

`src/mocks/`에 픽스처 + 지연을 넣은 fetch 래퍼 하나. MSW 같은 도구는 쓰지 않는다 — 화면 3개에 라이브러리 하나가 더 붙는 게 손해다.

- 상태 전이를 **실제로 재생**한다: `generating`(3초) → `building`(4초) → `uploading`(1초) → `ready`. 폴링 코드가 진짜로 동작하는지 여기서 검증된다.
- 실패 시나리오 픽스처를 별도로 둔다: 긴 `errorLog`가 들어있는 `failed` 버전 1개.
- `?mock=fail`, `?mock=slow` 같은 쿼리로 시나리오를 바꿀 수 있게 한다.

## 6. 완료 기준

- 세 화면의 §2 상태를 전부 눌러볼 수 있다
- 폴링이 실제로 돌아 3단계가 순차로 보이고, `ready`/`failed`에서 멈춘다
- 모킹 레이어를 실제 fetch로 바꾸는 diff가 `src/mocks/` 삭제 + import 교체로 끝난다
- 브라우저에서 직접 확인했다 (스크린샷 아님)

## 7. 제외 (프로토타입 이후)

인증, `/`·`/settings`, 실제 LLM·빌드·S3, 코드 에디터(Monaco), 이메일 클라이언트별 프리뷰, 모바일 레이아웃.
