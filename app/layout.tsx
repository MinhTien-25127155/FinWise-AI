import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/ToastProvider";
import { AppShell } from "@/components/AppShell";
import { AppLockProvider } from "@/components/AppLockProvider";
import { PwaRegister } from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "FinWise AI — Sổ Thu Chi Thông Minh & Phân Bổ Dòng Tiền",
  description:
    "Quản lý thu chi cá nhân tích hợp AI, tự động phân bổ hũ tài chính, quét hóa đơn OCR, dự báo dòng tiền và cố vấn tài chính.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "FinWise AI",
  },
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#070c12" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" suppressHydrationWarning className="h-full antialiased">
      <head>
        <meta name="color-scheme" content="light dark" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var m=document.querySelector('meta[name="color-scheme"]');var s=localStorage.getItem('color-scheme');if(m&&(s==='light'||s==='dark')){m.content=s;}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <ToastProvider>
            <PwaRegister />
            <AppLockProvider>
              <AppShell>{children}</AppShell>
            </AppLockProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
