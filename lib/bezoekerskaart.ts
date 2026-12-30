import { createHmac, timingSafeEqual } from "node:crypto";
import { isEigenDomein } from "./org";
import { supabaseAdmin } from "./supabase/admin";

// Publieke bezoekerskaart (/k/<adres>). Bezoekers spreken nooit rechtstreeks de databank aan: het netwerk van Vercel
// bewaart elk antwoord, en vraagt hoogstens om de paar seconden een nieuw. Valt de databank weg, dan blijft het bewaarde
// antwoord een dag bruikbaar (stale-if-error).
export const SLUG = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
export const VOORBEELD = "voorbeeld";

export function cache(sec: number, oud = 86400): Record<string, string> {
  return { "Cache-Control": "public, max-age=0, must-revalidate", "Vercel-CDN-Cache-Control": `public, s-maxage=${sec}, stale-while-revalidate=${sec * 4}, stale-if-error=${oud}` };
}
// Eén versie van de kaart, en elke foto, verandert nooit: de gsm houdt ze voor altijd. Het netwerk vraagt ze na een paar
// minuten opnieuw, zodat een kaart die een toegangscode krijgt of offline gaat ook daar snel verdwijnt.
export const VOOR_ALTIJD = { "Cache-Control": "public, max-age=31536000, immutable", "Vercel-CDN-Cache-Control": "public, s-maxage=300, stale-while-revalidate=60, stale-if-error=86400" };
export const PRIVE = { "Cache-Control": "private, no-store" };
export const nietGevonden = () => new Response("Niet gevonden", { status: 404, headers: { ...cache(15, 0), "Content-Type": "text/plain; charset=utf-8" } });
export const opSlot = () => new Response("Toegangscode nodig", { status: 401, headers: { ...PRIVE, "Content-Type": "text/plain; charset=utf-8" } });

type Kaart = { slug: string; toegangscode: string | null; toegang_sleutel: string };
export type Rij = { kaart_id: string; plan_id: string; versie: number; bezoekerskaarten: Kaart; [k: string]: unknown };
export async function publicatie(slug: string, kolommen = ""): Promise<Rij | null> {
  if (!SLUG.test(slug) || slug === VOORBEELD) return null;
  const { data, error } = await supabaseAdmin().from("kaart_publicaties").select(`kaart_id, plan_id, versie, ${kolommen ? `${kolommen}, ` : ""}bezoekerskaarten!inner(slug, toegangscode, toegang_sleutel)`).eq("bezoekerskaarten.slug", slug).eq("aan", true).maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as Rij | null;
}

// Welke kaart staat er op dit eigen domein? pad = het woord na het domein, leeg voor het domein zelf.
export async function opDomein(domein: string, pad: string): Promise<string | null> {
  if (!/^[a-z0-9.-]{4,190}$/.test(domein) || !/^[a-z0-9-]{0,39}$/.test(pad)) return null;
  const { data, error } = await supabaseAdmin().from("bezoekerskaarten").select("slug").eq("domein", domein).eq("domein_pad", pad).maybeSingle(); if (error) throw new Error(error.message);
  return (data?.slug as string) || null;
}

// Een kaart met toegangscode komt nooit in de cache van het netwerk. Wie de juiste code gaf, heeft de sleutel in een cookie.
export const metCode = (r: Rij) => r.bezoekerskaarten.toegangscode != null;
export const bewaar = (r: Rij, anders: Record<string, string>) => (metCode(r) ? PRIVE : anders);
const cookieNaam = (id: string) => `tk-${id}`;
export function magErin(r: Rij, req: Request): boolean {
  if (!metCode(r)) return true;
  const n = `${cookieNaam(r.kaart_id)}=`; const w = (req.headers.get("cookie") || "").split(/;\s*/).find((c) => c.startsWith(n))?.slice(n.length) || "";
  const a = Buffer.from(w); const b = Buffer.from(r.bezoekerskaarten.toegang_sleutel); return a.length === b.length && timingSafeEqual(a, b);
}
// Op een eigen domein staat de kaart niet onder /k/, dus geldt de cookie daar voor het hele domein.
export const cookie = (id: string, sleutel: string, host = "") => `${cookieNaam(id)}=${sleutel}; Path=${host && !isEigenDomein(host) ? "/" : "/k/"}; Max-Age=5184000; HttpOnly; Secure; SameSite=Lax`;

// Tegen het raden van codes tellen we pogingen per netwerk. We bewaren geen adres, enkel een afgeleide die we een dag houden.
export function wieVan(req: Request): string {
  const ip = (req.headers.get("x-vercel-forwarded-for") || req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  const net = ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
  return createHmac("sha256", process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "lokaal").update(net).digest("hex").slice(0, 40);
}

// Meldingen gelden voor alle kaarten van het plan, of enkel voor de gekozen kaarten. Andere kaarten krijgen ze niet te zien.
// Daarnaast de stand van de wegen (open, druk, dicht), zolang die geldt.
export async function meldingenVan(r: Rij): Promise<{ m: unknown[]; w: Record<string, { s: string; tot?: string }> }> {
  const { data, error } = await supabaseAdmin().from("kaart_meldingen").select("meldingen, wegen").eq("plan_id", r.plan_id).maybeSingle(); if (error) throw new Error(error.message);
  const l = (data?.meldingen || []) as { id: string; tekst: unknown; ernst?: string; tot?: string | null; kaarten?: string[] | null }[];
  const nu = Date.now(); const w = Object.fromEntries(Object.entries((data?.wegen || {}) as Record<string, { s: string; tot?: string }>).filter(([, x]) => !x.tot || Date.parse(x.tot) > nu).map(([id, x]) => [id, { s: x.s, ...(x.tot ? { tot: x.tot } : {}) }]));
  return { w, m: l.filter((m) => !Array.isArray(m.kaarten) || m.kaarten.includes(r.kaart_id)).map((m) => ({ id: m.id, tekst: m.tekst, ernst: m.ernst, tot: m.tot ?? null })) };
}
