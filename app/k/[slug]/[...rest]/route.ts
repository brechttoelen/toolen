import { supabaseAdmin } from "@/lib/supabase/admin";
import { bewaar, cache, cookie, magErin, meldingenVan, nietGevonden, opSlot, PRIVE, publicatie, wieVan, SLUG, VOOR_ALTIJD, VOORBEELD } from "@/lib/bezoekerskaart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type P = { params: Promise<{ slug: string; rest: string[] }> };
const json = (d: unknown, headers: Record<string, string>) => new Response(JSON.stringify(d), { headers: { ...headers, "Content-Type": "application/json; charset=utf-8" } });

export async function GET(req: Request, { params }: P) {
  const { slug, rest } = await params;
  const nu = rest.length === 1 && rest[0] === "nu.json"; const k = rest.length === 1 && /^kaart-(\d{1,9})\.json$/.exec(rest[0]); const f = rest.length === 2 && rest[0] === "foto" && /^([0-9a-f-]{36})\.jpg$/.exec(rest[1]);
  if (!nu && !k && !f) return nietGevonden();
  const r = await publicatie(slug, f ? "fotos:gegevens->fotos, draai:gegevens->draai" : ""); if (!r) return nietGevonden(); if (!magErin(r, req)) return opSlot();
  // Klein bestand dat gsm's af en toe opnieuw vragen: de versie van de kaart, de meldingen en de stand van de wegen.
  if (nu) return json({ v: r.versie, ...(await meldingenVan(r)) }, bewaar(r, cache(20)));
  if (k) {
    if (Number(k[1]) > r.versie) return nietGevonden(); const g = await publicatie(slug, "gegevens"); if (!g) return nietGevonden(); if (!magErin(g, req)) return opSlot();
    // Een oudere versie wordt nog even gevraagd vlak na het publiceren: geef dan gewoon de nieuwste.
    return json(g.gegevens, bewaar(g, Number(k[1]) === g.versie ? VOOR_ALTIJD : cache(30)));
  }
  // Enkel foto's die in de gepubliceerde kaart staan.
  if (!f || ![r.fotos, r.draai].some((l) => Array.isArray(l) && l.includes(f[1]))) return nietGevonden();
  const b = await supabaseAdmin().storage.from("maps").download(`${r.plan_id}/bezoekers/${f[1]}.jpg`); if (b.error || !b.data) return nietGevonden();
  return new Response(b.data, { headers: { ...bewaar(r, VOOR_ALTIJD), "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff" } });
}

// De toegangscode nakijken. Klopt ze, dan bewaart de browser de sleutel van deze kaart.
async function openen(req: Request, slug: string) {
  const tekst = await req.text(); let code = ""; try { code = String(JSON.parse(tekst.slice(0, 200))?.code ?? "").slice(0, 60); } catch { /* geen geldige aanvraag: telt als foute code */ }
  const { data, error } = await supabaseAdmin().rpc("kaart_open", { p_slug: slug, p_code: code, p_wie: wieVan(req) }); if (error) throw new Error(error.message);
  const u = data as { status: string; id?: string; sleutel?: string }; const status = { ok: 200, geen: 200, fout: 403, wacht: 429 }[u.status] || 403;
  return new Response(JSON.stringify({ status: u.status }), { status, headers: { ...PRIVE, "Content-Type": "application/json; charset=utf-8", ...(u.status === "ok" ? { "Set-Cookie": cookie(u.id!, u.sleutel!, req.headers.get("host") || "") } : {}) } });
}

// Zoekwoorden, zonder gegevens over de bezoeker.
export async function POST(req: Request, { params }: P) {
  const { slug, rest } = await params; const klaar = new Response(null, { status: 204 });
  if (rest.length !== 1 || !SLUG.test(slug) || slug === VOORBEELD) return nietGevonden();
  if (rest[0] === "open") return openen(req, slug);
  if (rest[0] !== "zoek") return nietGevonden();
  const tekst = await req.text(); if (tekst.length > 4000) return klaar;
  let l: unknown; try { l = JSON.parse(tekst); } catch { return klaar; }
  if (!Array.isArray(l)) return klaar;
  const w = l.slice(0, 20).filter((x) => x && typeof x.w === "string").map((x) => ({ w: String(x.w).slice(0, 40), n: x.n === true }));
  if (w.length) await supabaseAdmin().rpc("zoek_tellen", { p_slug: slug, p_woorden: w });
  return klaar;
}
