import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-be-vietnam",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pháp luật Đại cương | Trường Đại học Y Dược Cần Thơ (CTUMP)",
  description:
    "Hệ thống tự học, tự nghiên cứu học phần Pháp luật Đại cương – Trường Đại học Y Dược Cần Thơ. Thượng tôn pháp luật – Vững vàng y đức.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased selection:bg-[#004389] selection:text-white">
        {children}
      </body>
    </html>
  );
}
