import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import Inlogkader from "@/components/Inlogkader";
import MfaScherm from "@/components/MfaScherm";
import { mfaStap } from "@/lib/mfa";
import { huisstijlVan } from "@/lib/huisstijlServer";
import NietInPakket from "@/components/mobiel/NietInPakket";

// Toolen Maps op de gsm: eigen schil zonder zijbalk. Login en 2FA zoals de rest van de app.
export const metadata: Metadata = {
  title: "Toolen Maps",
  manifest: "/pwa/manifest",
  // Statusbalk "default" zoals de FLCS Hub: met "black-translucent" maakt iOS het venster op het beginscherm
  // de hoogte van de statusbalk te kort en bleef onderaan een strook leeg (achtergrond van het manifest).
  // iOS leest dit enkel bij het toevoegen aan het beginscherm: na een wijziging de app opnieuw toevoegen.
  appleWebApp: { capable: true, title: "Toolen", statusBarStyle: "default" },
  icons: { apple: "/pwa/icoon/180" },
};

// Witte statusbalk (zoals de FLCS Hub): sluit aan op de witte kop van de Eventdag.
export function generateViewport(): Viewport {
  return { themeColor: "#ffffff", width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };
}

export default async function MobielLayout({ children, params }: { children: React.ReactNode; params: Promise<{ org: string }> }) {
  const { org } = await params;
  const supabase = await supabaseServer(org);
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect(`/login?verder=${encodeURIComponent("/maps/mobiel")}`);
  const stap = await mfaStap(supabase);
  if (stap) return <Inlogkader huisstijl={await huisstijlVan(org)}><MfaScherm stap={stap} /></Inlogkader>;
  // De gsm-app is een module van het pakket.
  const { data: o } = await supabase.from("organisaties").select("naam, modules").eq("slug", org).maybeSingle();
  if (o && !(o.modules || []).includes("mobiel")) return <Inlogkader huisstijl={await huisstijlVan(org)}><NietInPakket naam={o.naam} /></Inlogkader>;
  return <>{children}</>;
}
