import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import NoticePopup from "@/components/NoticePopup";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://www.cjjbni.com"),

  title: "청주공항 출발 전세기 전문 여행사",

  description:
    "청주공항 출발 전세기 전문 여행사. 장가계, 백두산, 하문(샤먼), 토루, 계림, 천저우, 말레이시아 골프 여행의 출발일, 상품가격, 상세 일정 및 특가 상품을 확인하세요.",

  keywords: [
    "청주공항 여행",
    "청주공항 출발 해외여행",
    "청주공항 출발 중국여행",
    "청주공항 출발 전세기",
    "청주공항 출발 직항",
    "청주공항 출발 장가계",
    "청주공항 출발 백두산",
    "청주공항 출발 하문",
    "청주공항 출발 샤먼",
    "청주공항 출발 토루",
    "청주공항 출발 계림",
    "청주공항 출발 천저우",
    "말레이시아 골프여행",
    "청주공항 여행 특가",
    "청주 여행사",
  ],

  openGraph: {
    title: "청주공항 출발 전세기 전문 여행사",
    description:
      "청주에서 떠나는 특별한 해외여행. 장가계, 백두산, 하문, 계림, 말레이시아 골프 여행 및 전세기 특가 상품을 만나보세요.",
    url: "https://www.cjjbni.com",
    siteName: "BNI AIR TRAVEL",
    locale: "ko_KR",
    type: "website",
  },

  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        <NoticePopup />
      </body>
    </html>
  );
}
