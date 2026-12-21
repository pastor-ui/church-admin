import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/modules/auth/AuthProvider";
import { ChurchStoreProvider } from "@/lib/mock-store";
import { AppShell } from "@/components/AppShell";
import { PUBLIC_CHURCH_NAME, buildAppTitle } from "@/lib/church-name";

export const metadata: Metadata = {
  title: buildAppTitle(PUBLIC_CHURCH_NAME),
  description: "반석위 (BanseokWi) · 교회 교적·출석·목회·재정 관리 웹앱 (반응형 PWA)",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f766e",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        {/* Pretendard: 0 내부에 점 없는 선명한 고딕 숫자 (미로딩 시 맑은 고딕으로 자동 대체) */}
        <link
          rel="stylesheet"
          crossOrigin="anonymous"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body className="min-h-screen bg-slate-100/80 text-slate-900 antialiased">
        {/* AuthProvider 가 바깥: ChurchStoreProvider·AppShell 이 useAuth() 로 권한을 읽음 */}
        <AuthProvider>
          <ChurchStoreProvider>
            <AppShell>{children}</AppShell>
          </ChurchStoreProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
