import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DOSCO SAFETY SYSTEM",
  description: "동아스틸-협력사 안전보건 통합 시스템",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-192.png",
  },
  appleWebApp: {
    capable: true,
    title: "동아스틸-협력사 안전보건 통합 시스템",
    statusBarStyle: "default",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}