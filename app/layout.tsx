import type { Metadata, Viewport } from "next";
import "@fontsource-variable/rubik";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "בדרך", description: "תחבורה ציבורית בישראל, בלי פרסומות",
  appleWebApp: { capable: true, title: "בדרך", statusBarStyle: "default" },
  icons: { icon: "/icon-192.png", apple: "/apple-icon.png" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#12263f" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="he" dir="rtl"><body>{children}</body></html>;
}
