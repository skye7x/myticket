import type { Metadata, Viewport } from "next";
import "@fontsource-variable/bricolage-grotesque";
import "./globals.css";

export const metadata: Metadata = { title: "MyTicket", description: "Bilety i przesiadki w jednym miejscu.", manifest: "/manifest.webmanifest", icons: { icon: "/icon.svg" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#e9e6df" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="pl"><body>{children}</body></html>);
}
