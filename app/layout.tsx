import "./globals.css";
import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import Providers from "./providers";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body-face",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display-face",
});

export const metadata: Metadata = {
  title: "NPS Assistant — Nepal Police School, Rautahat",
  description:
    "Bilingual AI assistant for Nepal Police School, Garuda, Rautahat. Ask about admissions, fees, hostel, routines, and campus life in English or Nepali.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${inter.variable}`}>
      <body className="min-h-screen font-sans text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
