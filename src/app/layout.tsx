import type { Metadata } from "next";
import { QaBar } from "@/components/QaBar";
import "./globals.css";

export const metadata: Metadata = {
  title: "html-maker",
  description: "랜딩페이지 · 이메일 HTML 생성기 (프론트 목업)",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body className="flex h-screen flex-col overflow-hidden">
        <QaBar />
        {children}
      </body>
    </html>
  );
}
