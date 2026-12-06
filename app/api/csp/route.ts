import type { NextRequest } from "next/server";
import { adminIngesteld, supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

// Meldingen van de Content-Security-Policy (rapportmodus). Komen als fout "CSP: …" in Beheer › Systeem.
// fout_melden begrenst het aantal per uur, dus misbruik vult de lijst niet.
export async function POST(req: NextRequest) {
  try {
    const tekst = (await req.text()).slice(0, 20000);
    const j = JSON.parse(tekst || "{}");
    const lijst: Record<string, unknown>[] = Array.isArray(j) ? j.map((x) => x?.body || {}) : [j["csp-report"] || j];
    if (adminIngesteld()) {
      for (const r of lijst.slice(0, 5)) {
        const richtlijn = String(r["effective-directive"] || r.effectiveDirective || r["violated-directive"] || "?");
        const bron = String(r["blocked-uri"] || r.blockedURL || "?");
        const pagina = String(r["document-uri"] || r.documentURL || "");
        await supabaseAdmin().rpc("fout_melden", { p: { bron: "server", bericht: `CSP: ${richtlijn} blokkeert ${bron}`.slice(0, 500), stapel: String(r["script-sample"] || r.sample || "").slice(0, 500), adres: pagina.replace(/[?#].*$/, "").slice(0, 300), versie: process.env.NEXT_PUBLIC_VERSIE || "" } });
      }
    }
  } catch { /* ongeldige melding: negeren */ }
  return new Response(null, { status: 204 });
}
