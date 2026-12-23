import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OptaReach Unibox API Client",
  description: "A server-key-safe shared inbox client using OptaReach conversation and message resources.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
