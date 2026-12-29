import { NIET_BEWAREN, standFiche } from "@/lib/standhouder";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { schoonGegevens } from "@/components/eventkaart/stand";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type P = { params: Promise<{ token: string }> };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export async function GET(_req: Request, { params }: P) {
  const f = await standFiche((await params).token); const v = process.env.NEXT_PUBLIC_VERSIE || "lokaal";
  const html = `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Jouw stand</title><meta name="robots" content="noindex"><link rel="icon" href="/icon.svg"><link rel="stylesheet" href="/m/stand.css?v=${v}"></head><body><div id="app">${f ? "" : '<main class="dicht"><h1>Deze link werkt niet meer</h1><p>Vraag een nieuwe link aan de organisatie.</p><p lang="fr">Ce lien n’est plus valable. Demandez un nouveau lien à l’organisation.</p><p lang="en">This link no longer works. Ask the organiser for a new one.</p></main>'}</div>${f ? `<script src="/m/stand.js?v=${v}" defer></script>` : ""}</body></html>`;
  return new Response(html, { status: f ? 200 : 404, headers: { ...NIET_BEWAREN, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP } });
}

// Doorsturen naar de organisatie. Enkel bekende velden, en nooit rechtstreeks online.
export async function POST(req: Request, { params }: P) {
  const { token } = await params; const antwoord = (s: number, d: unknown) => new Response(JSON.stringify(d), { status: s, headers: { ...NIET_BEWAREN, "Content-Type": "application/json; charset=utf-8" } });
  const f = await standFiche(token); if (!f) return antwoord(404, { fout: "link" }); if (!f.open) return antwoord(403, { fout: "gesloten" });
  const tekst = await req.text(); if (tekst.length > 40000) return antwoord(413, { fout: "groot" });
  let d: unknown; try { d = JSON.parse(tekst); } catch { return antwoord(400, { fout: "vorm" }); }
  const { data, error } = await supabaseAdmin().rpc("stand_insturen", { p_token: token, p_voorstel: schoonGegevens(d) }); if (error) throw new Error(error.message);
  return data ? antwoord(200, { ok: true }) : antwoord(403, { fout: "gesloten" });
}
