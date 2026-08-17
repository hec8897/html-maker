# 디자인 원본

`HTML Maker Prototype (standalone).html`(gzip+base64로 묶인 단일 파일 프로토타입)에서 추출한 내용이다.
원본 파일 자체는 2026-08-17에 소실됐고, 커밋 전이라 git으로 복구할 수 없었다. 아래가 남은 전부다.

| 파일 | 내용 |
|---|---|
| `prototype-source.html` | **디자인 본체.** 세 화면의 마크업·인라인 스타일과 상태 로직(`sc-*` 템플릿 + `DCLogic` 클래스) |
| `runtime-dc.js` | 프로토타입 런타임 (생성물, 재취득 불가) |
| `runtime-react.js` / `runtime-react-dom.js` | React 18 production 번들 |

`prototype-source.html`이 `src/`의 Next.js 목업이 참조한 기준이다. 팔레트·레이아웃·상태 목록을 다시 확인할 때 이 파일을 본다.
런타임 3개는 프로토타입을 다시 브라우저에서 띄워봐야 할 때만 필요하다.
