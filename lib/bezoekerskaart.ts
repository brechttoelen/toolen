import { supabaseAdmin } from "./supabase/admin";

// Publieke bezoekerskaart (/k/<adres>). Bezoekers spreken nooit rechtstreeks de databank aan: het netwerk van Vercel
// bewaart elk antwoord, en vraagt hoogstens om de paar seconden een nieuw. Valt de databank weg, dan blijft het bewaarde
// antwoord een dag bruikbaar (stale-if-error).
export const SLUG = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;
export const VOORBEELD = "voorbeeld";

export function cache(sec: number, oud = 86400): Record<string, string> {
  return { "Cache-Control": "public, max-age=0, must-revalidate", "Vercel-CDN-Cache-Control": `public, s-maxage=${sec}, stale-while-revalidate=${sec * 4}, stale-if-error=${oud}` };
}
export const VOOR_ALTIJD = { "Cache-Control": "public, max-age=31536000, immutable" };
export const nietGevonden = () => new Response("Niet gevonden", { status: 404, headers: { ...cache(15, 0), "Content-Type": "text/plain; charset=utf-8" } });

type Rij = { kaart_id: string; plan_id: string; versie: number; meldingen: unknown; [k: string]: unknown };
export async function publicatie(slug: string, kolommen: string): Promise<Rij | null> {
  if (!SLUG.test(slug) || slug === VOORBEELD) return null;
  const { data, error } = await supabaseAdmin().from("kaart_publicaties").select(`kaart_id, plan_id, versie, meldingen, ${kolommen}, bezoekerskaarten!inner(slug)`).eq("bezoekerskaarten.slug", slug).eq("aan", true).maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as Rij | null;
}
