import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
// Lettertypes in de repo zelf (app/lettertypes): geen plug-in en geen Google Fonts tijdens de build.
import "./lettertypes.css";
import "./toolen.css";
import "./globals.css";
import FoutMelder from "@/components/FoutMelder";
import ZoekKeuzelijst from "@/components/ZoekKeuzelijst";

export const metadata: Metadata = {
  title: { default: "Toolen", template: "%s · Toolen" },
  description: "Eventsites plannen op schaal",
};

export const viewport: Viewport = {
  themeColor: "#022056",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Elke pagina per aanvraag opbouwen: enkel dan kan Next de nonce van de Content-Security-Policy op de scripts zetten.
  await connection();
  return (
    <html lang="nl" suppressHydrationWarning>
      <body><FoutMelder /><ZoekKeuzelijst />{children}</body>
    </html>
  );
}
