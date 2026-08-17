// 미리보기 iframe에 넣을 자리표시자 HTML.
// 실제 구현에서는 스토리지 presigned URL을 iframe src로 쓴다 — 이 파일은 그때 사라진다.

export function buildLandingHTML(name: string, n: number): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;font-family:system-ui,sans-serif;color:#16181c;background:#fff}
.hero{padding:96px 40px;text-align:center;background:#12141a;color:#fff}
.hero h1{font-size:40px;margin:0 0 16px}
.hero p{font-size:16px;color:#aab0b8;max-width:520px;margin:0 auto 28px}
.btn{display:inline-block;background:#4fd1a5;color:#0a1512;padding:12px 28px;border-radius:6px;font-size:14px;text-decoration:none}
.feat{display:flex;gap:24px;padding:64px 40px;max-width:960px;margin:0 auto}
.feat div{flex:1;text-align:center}
.feat h3{font-size:16px;margin:0 0 8px}
.feat p{font-size:13px;color:#666;line-height:1.6}
footer{padding:32px;text-align:center;font-size:12px;color:#999;border-top:1px solid #eee}
</style></head><body>
<div class="hero">
  <h1>${name}</h1>
  <p>플레이스홀더 랜딩페이지 미리보기입니다 — v${n}</p>
  <a class="btn" href="#">지금 시작하기</a>
</div>
<div class="feat">
  <div><h3>기능 A</h3><p>생성된 섹션 자리표시자입니다.</p></div>
  <div><h3>기능 B</h3><p>생성된 섹션 자리표시자입니다.</p></div>
  <div><h3>기능 C</h3><p>생성된 섹션 자리표시자입니다.</p></div>
</div>
<footer>© placeholder preview — html-maker</footer>
</body></html>`;
}

export function buildEmailHTML(name: string, n: number): string {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
body{margin:0;background:#eef0f2;font-family:system-ui,sans-serif;}
</style></head><body>
<table role="presentation" width="100%"><tr><td align="center" style="padding:32px 12px;">
  <table role="presentation" width="560" style="background:#fff;border-radius:8px;overflow:hidden;">
    <tr><td style="background:#12141a;padding:28px;text-align:center;color:#fff;font-size:18px;font-weight:600;">${name}</td></tr>
    <tr><td style="padding:32px 28px;color:#333;font-size:14px;line-height:1.7;">
      플레이스홀더 이메일 본문입니다 — v${n}. 실제 발신 전 렌더링 확인용 자리표시자 콘텐츠입니다.
      <div style="margin-top:20px;">
        <a href="#" style="background:#4fd1a5;color:#0a1512;padding:12px 22px;border-radius:6px;text-decoration:none;font-size:13px;">버튼</a>
      </div>
    </td></tr>
    <tr><td style="padding:18px 28px;color:#999;font-size:11px;border-top:1px solid #eee;">수신거부 · placeholder preview</td></tr>
  </table>
</td></tr></table>
</body></html>`;
}
