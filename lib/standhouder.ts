import { supabaseAdmin } from "./supabase/admin";

// Invulpagina voor standhouders (/s/<token>). De link is geheim en wordt nergens bewaard door het netwerk of zoekmachines.
export const TOKEN = /^[0-9a-f]{40}$/;
export const NIET_BEWAREN: Record<string, string> = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
export type Fiche = { naam: string; nummer: string; gegevens: Record<string, unknown>; voorstel: Record<string, unknown> | null; status: string | null; boodschap: string; event: string; open: boolean; [k: string]: unknown };
export async function standFiche(token: string): Promise<Fiche | null> {
  if (!TOKEN.test(token)) return null;
  const { data, error } = await supabaseAdmin().rpc("stand_fiche", { p_token: token }); if (error) throw new Error(error.message);
  return (data as Fiche | null) || null;
}
// Een jpg, en niets anders dat zich zo voordoet.
export const isJpg = (b: Uint8Array) => b.length > 100 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
