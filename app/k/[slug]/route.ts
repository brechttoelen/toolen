import { cache, publicatie, SLUG, VOORBEELD } from "@/lib/bezoekerskaart";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'";

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug.toLowerCase(); let titel = "Kaart"; let status = 200; let kleur = "#124c8c";
  if (!SLUG.test(slug)) status = 404;
  else if (slug !== VOORBEELD) {
    const r = await publicatie(slug, "titel:gegevens->titel, accent:gegevens->kleuren->>accent");
    if (!r) status = 404;
    else { const t = r.titel as Record<string, string> | string | null; titel = (typeof t === "string" ? t : t && (t.nl || Object.values(t)[0])) || titel; if (/^#[0-9a-f]{6}$/i.test(String(r.accent))) kleur = String(r.accent); }
  }
  const v = process.env.NEXT_PUBLIC_VERSIE || "lokaal";
  const html = `<!doctype html><html lang="nl" data-slug="${status === 200 ? esc(slug) : ""}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(titel)}</title><meta name="theme-color" content="${kleur}"><meta name="robots" content="noindex"><link rel="icon" href="/icon.svg"><link rel="preload" href="/fonts/kaart/montserrat-600.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/m/bezoeker.css?v=${v}"></head><body><div id="app">${status === 200 ? "" : '<div class="tk-fout"><p>Deze kaart staat niet online.</p><p>This map is not online.</p></div>'}</div>${status === 200 ? `<script src="/m/bezoeker.js?v=${v}" defer></script>` : ""}</body></html>`;
  return new Response(html, { status, headers: { ...cache(status === 200 ? 120 : 15, status === 200 ? 86400 : 0), "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": CSP, "Referrer-Policy": "no-referrer" } });
}
