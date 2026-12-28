import { supabaseAdmin } from "@/lib/supabase/admin";
import { cache, nietGevonden, publicatie, SLUG, VOOR_ALTIJD, VOORBEELD } from "@/lib/bezoekerskaart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type P = { params: Promise<{ slug: string; rest: string[] }> };
const json = (d: unknown, headers: Record<string, string>) => new Response(JSON.stringify(d), { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });

export async function GET(_req: Request, { params }: P) {
  const { slug, rest } = await params;
  // Klein bestand dat gsm's af en toe opnieuw vragen: de versie van de kaart en de meldingen.
  if (rest.length === 1 && rest[0] === "nu.json") { const r = await publicatie(slug, "gepubliceerd_op"); return r ? json({ v: r.versie, m: r.meldingen }, cache(20)) : nietGevonden(); }
  const k = rest.length === 1 && /^kaart-(\d{1,9})\.json$/.exec(rest[0]);
  if (k) {
    const r = await publicatie(slug, "gegevens"); if (!r || Number(k[1]) > r.versie) return nietGevonden();
    // Een oudere versie wordt nog even gevraagd vlak na het publiceren: geef dan gewoon de nieuwste.
    return json(r.gegevens, Number(k[1]) === r.versie ? VOOR_ALTIJD : cache(30));
  }
  const f = rest.length === 2 && rest[0] === "foto" && /^([0-9a-f-]{36})\.jpg$/.exec(rest[1]);
  if (f && SLUG.test(slug) && slug !== VOORBEELD) {
    // Enkel foto's die in de gepubliceerde kaart staan.
    const r = await publicatie(slug, "fotos:gegevens->fotos"); if (!r || !Array.isArray(r.fotos) || !r.fotos.includes(f[1])) return nietGevonden();
    const b = await supabaseAdmin().storage.from("maps").download(`${r.plan_id}/bezoekers/${f[1]}.jpg`); if (b.error || !b.data) return nietGevonden();
    return new Response(b.data, { headers: { ...VOOR_ALTIJD, "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff" } });
  }
  return nietGevonden();
}

// Zoekwoorden, zonder gegevens over de bezoeker.
export async function POST(req: Request, { params }: P) {
  const { slug, rest } = await params; const klaar = new Response(null, { status: 204 });
  if (rest.length !== 1 || rest[0] !== "zoek" || !SLUG.test(slug)) return nietGevonden();
  const tekst = await req.text(); if (tekst.length > 4000) return klaar;
  let l: unknown; try { l = JSON.parse(tekst); } catch { return klaar; }
  if (!Array.isArray(l)) return klaar;
  const w = l.slice(0, 20).filter((x) => x && typeof x.w === "string").map((x) => ({ w: String(x.w).slice(0, 40), n: x.n === true }));
  if (w.length) await supabaseAdmin().rpc("zoek_tellen", { p_slug: slug, p_woorden: w });
  return klaar;
}
