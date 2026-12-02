import type { Metadata } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const sans = Schibsted_Grotesk({
  variable: "--font-sans",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Whysly: every meeting, documented and understood",
  description:
    "Whysly transcribes both sides of your calls, translates them, suggests replies when you are asked a question, and writes the summary, decisions and action items when the meeting ends. Free and open source for Windows.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
