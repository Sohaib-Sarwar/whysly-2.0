import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";
import Reveal from "./reveal";

const sans = Schibsted_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Whysly: every meeting, documented and understood",
  description:
    "Live transcript and translation during your calls. Summary, decisions and action items the moment they end. Free and open source for Windows.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} antialiased`} suppressHydrationWarning>
      <head>
        {/* Marks JavaScript as available before first paint, so reveal animations never flash */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body>
        {children}
        <Reveal />
      </body>
    </html>
  );
}
