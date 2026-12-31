import type { Metadata, Viewport } from "next";
import "@fontsource-variable/assistant";
import { themeScript } from "@/lib/theme-script";
import "maplibre-gl/dist/maplibre-gl.css";
import Offline from "@/components/Offline";
import { ToastStack } from "@/components/ux";
import "@/components/ux/ux.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "סע לקיבינימט", description: "תחבורה ציבורית בישראל, בלי פרסומות",
  appleWebApp: { capable: true, title: "Kibi", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-icon.png" },
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover", colorScheme: "light dark",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#0b5c58" }, { media: "(prefers-color-scheme: dark)", color: "#0c1a1b" }],
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="he" dir="rtl" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body>{children}<ToastStack /><Offline /></body></html>;
}
