# html-maker

자연어 요청으로 랜딩페이지·이메일 HTML을 만드는 사내 도구.

- 설계: `docs/superpowers/specs/2026-08-16-html-maker-design.md`
- 프론트 프로토타입 범위: `docs/superpowers/specs/2026-08-17-frontend-prototype-handoff.md`

현재 상태는 **프론트 목업**이다. 백엔드·LLM·스토리지는 아직 없고, 데이터는 `src/mocks/`에서 온다.

```bash
pnpm dev        # http://localhost:3000 → /new 로 리다이렉트
```

상단 "QA · 상태 전환" 바로 화면과 상태를 전환한다. 시나리오는 쿼리 파라미터라서 URL로 공유된다.

| 화면 | 시나리오 |
|---|---|
| `/new` | `?mock=no-presets` · `invalid` · `submitting` |
| `/p/[id]` | (없음=라이브 진행) · `generating` · `building` · `uploading` · `ready` · `failed` · `empty-history` · `long-history` · `source5` · `source50` · `email` |
| `/v/[versionId]` | (없음=ready) · `failed` · `notfound` |

쿼리 없는 `/p/[id]`는 생성 중 → 빌드 중 → 업로드 중 → 완료를 8초에 걸쳐 실제로 재생한다. 폴링 UI가 도는지 확인하는 용도이며, 그 타이머 `useEffect`가 나중에 1초 폴링으로 교체될 자리다.
