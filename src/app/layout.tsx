import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Love from Heart — 3D Interactive Particle Experience",
  description:
    "An interactive 3D particle heart experience crafted with Three.js and Next.js.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#2C1843",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="bg-[#2C1843]">
      <body className="bg-[#2C1843] text-[#FFEA00] antialiased selection:bg-[#EB8322]/30 selection:text-[#FFEA00]">
        {children}
      </body>
    </html>
  );
}
