import { NextResponse, type NextRequest } from "next/server";
import type { CookieOptions } from "@supabase/ssr";
import { HOOFDDOMEIN, geldigeSlug, isEigenDomein, klantDomein, subdomein } from "@/lib/org";
import { cookieOpties } from "@/lib/supabase/cookie";
import { SUPABASE_URL, SUPABASE_KEY, supabaseIngesteld } from "@/lib/supabase/env";

// Adressen:
//   <org>.toolen.be/...   → intern /<org>/...  (bv. flcs.toolen.be/maps → /flcs/maps)
//   login.toolen.be       → /login
//   toolen.be, www        → bedrijfssite (geen herschrijving)
//   map.klant.com         → intern /kd/map.klant.com (digitale kaart op een eigen domein)
// Lokaal en op Vercel-previews: ?org=<slug> (onthouden in de cookie toolen_org) of TOOLEN_STANDAARD_ORG.

const ORG_COOKIE = "toolen_org";
const ZONDER_ORG = ["/login", "/auth", "/kies", "/beheer", "/mfa", "/uitnodiging", "/wachtwoord", "/account", "/api/", "/b/"]; // centraal, nooit onder een organisatie

export async function middleware(req: NextRequest) {
  // Een fout hier mag nooit de hele site laten vallen: dan gewoon zonder herschrijving verder.
  try {
    return await route(req);
  } catch (e) {
    console.error("middleware", e);
    const res = NextResponse.next();
    res.headers.set("Content-Security-Policy", vasteCsp(req.nextUrl.pathname));
    return res;
  }
}

async function route(req: NextRequest) {
  const url = req.nextUrl.clone();
  const host = req.headers.get("host") || "";
  const pad = url.pathname;
  // Eigen domein van een klant: enkel digitale kaarten, nooit de app, het inloggen of de API.
  const klant = klantDomein(host);
  if (klant) { url.pathname = `/kd/${klant}${pad === "/" ? "" : pad.replace(/\/+$/, "")}`; url.search = ""; return NextResponse.rewrite(url); }

  const sub = subdomein(host);

  let doel: URL | null = null;
  let zetOrg: string | null = null;

  if (sub === "login") {
    if (!ZONDER_ORG.some((p) => pad.startsWith(p))) { url.pathname = `/login${pad === "/" ? "" : pad}`; doel = url; }
  } else if (sub && sub !== "www") {
    if (!geldigeSlug(sub)) return new NextResponse("Onbekend adres", { status: 404 });
    if (pad.startsWith("/login")) {
      // Inloggen gebeurt centraal; daarna terug naar deze organisatie.
      const terug = `https://${host}${url.searchParams.get("verder") || "/maps"}`;
      return NextResponse.redirect(`https://login.${HOOFDDOMEIN}/login?code=${encodeURIComponent(sub)}&verder=${encodeURIComponent(terug)}`);
    }
    if (!ZONDER_ORG.some((p) => pad.startsWith(p))) { url.pathname = `/${sub}${pad === "/" ? "" : pad}`; doel = url; }
  } else if (!isEigenDomein(host) || host.startsWith("localhost")) {
    // Preview of lokaal zonder subdomein.
    const gevraagd = url.searchParams.get("org");
    const org = (geldigeSlug(gevraagd) && gevraagd) || req.cookies.get(ORG_COOKIE)?.value || process.env.TOOLEN_STANDAARD_ORG || null;
    if (gevraagd && geldigeSlug(gevraagd)) zetOrg = gevraagd;
    const orgPad = /^\/(maps|d|instellingen|pwa)(\/|$)/.test(pad) || (pad === "/" && !!org);
    if (org && geldigeSlug(org) && orgPad) { url.pathname = `/${org}${pad === "/" ? "" : pad}`; doel = url; }
  }

  // Content-Security-Policy voor scripts, afgedwongen: enkel scripts met de nonce van deze aanvraag (en wat die laden) draaien.
  // Overtredingen gaan naar /api/csp (Beheer › Systeem › Fouten). Next zet de nonce zelf op zijn scripts als de kop in de aanvraag staat.
  const csp = pad.startsWith("/api/") || pad.startsWith("/b/") ? null : cspKop();
  const kop = new Headers(req.headers);
  // De browser krijgt één kop met de vaste regel én de regel voor scripts, en dezelfde waarde staat op de aanvraag:
  // zo leest Next de nonce (op Vercel ziet Next de afgedwongen kop van het antwoord, zie docs CSP-onderzoek).
  // Getest op proeftuin.toolen.be sinds 19/12: alle scripts krijgen de nonce. Noodrem: CSP_ENKEL_RAPPORT=1 in Vercel zet
  // de regel voor scripts terug in rapportmodus (niets geblokkeerd), zonder nieuwe code.
  const afdwingen = process.env.CSP_ENKEL_RAPPORT !== "1";
  // Eén kop: object-src en base-uri staan al in de vaste regel, die niet herhalen.
  const vol = csp ? `${vasteCsp(pad)}; ${csp.waarde.split("; ").filter((d) => !d.startsWith("object-src") && !d.startsWith("base-uri")).join("; ")}` : "";
  if (csp) {
    kop.set("x-nonce", csp.nonce);
    kop.set("content-security-policy", afdwingen ? vol : csp.waarde);
    if (afdwingen) kop.delete("content-security-policy-report-only"); else kop.set("content-security-policy-report-only", csp.waarde);
  }
  const res = doel ? NextResponse.rewrite(doel, { request: { headers: kop } }) : NextResponse.next({ request: { headers: kop } });
  if (csp && afdwingen) res.headers.set("Content-Security-Policy", vol);
  else if (csp) { res.headers.set("Content-Security-Policy-Report-Only", csp.waarde); res.headers.set("Content-Security-Policy", vasteCsp(pad)); }
  if (zetOrg) res.cookies.set(ORG_COOKIE, zetOrg, { path: "/", sameSite: "lax" });

  // Sessie verversen (Supabase SSR), enkel als er een sessie-cookie is.
  const heeftSessie = req.cookies.getAll().some((c) => c.name.startsWith("sb-"));
  if (heeftSessie && supabaseIngesteld() && sessieBijnaVerlopen(req)) {
    try {
      // Dynamisch geladen: een fout in de Supabase-bibliotheek kan de site nooit laten vallen.
      const { createServerClient } = await import("@supabase/ssr");
      const sb = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
        cookieOptions: cookieOpties(),
        cookies: {
          getAll: () => req.cookies.getAll(),
          setAll: (lijst: { name: string; value: string; options: CookieOptions }[]) => {
            lijst.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
          },
        },
      });
      await sb.auth.getUser();
    } catch (e) {
      console.error("sessie verversen", e);
    }
  }
  return res;
}

// De vaste regels van elke pagina (afgedwongen). Deellinks (/d/...) mogen ingebed worden, al de rest niet.
function vasteCsp(pad: string) {
  return `${pad.startsWith("/d/") ? "" : "frame-ancestors 'self'; "}object-src 'none'; base-uri 'self'; form-action 'self'`;
}

function cspKop() {
  const nonce = btoa(crypto.randomUUID());
  const waarde = [
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "report-uri /api/csp",
  ].join("; ");
  return { nonce, waarde };
}

// Verversen kost bij elke paginavraag een aanroep naar de databank. Het hoeft enkel als de sessie binnen
// 10 minuten verloopt: de vervaltijd staat in de cookie zelf. Is die niet te lezen, dan verversen zoals vroeger.
function sessieBijnaVerlopen(req: NextRequest): boolean {
  try {
    const stukken = req.cookies.getAll().filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name) || /^sb-toolen-test(\.\d+)?$/.test(c.name))
      .sort((a, b) => Number(a.name.split(".").pop()) - Number(b.name.split(".").pop()) || 0);
    if (!stukken.length) return true;
    let tekst = stukken.map((c) => c.value).join("");
    if (tekst.startsWith("base64-")) tekst = atob(tekst.slice(7).replace(/-/g, "+").replace(/_/g, "/"));
    else tekst = decodeURIComponent(tekst);
    const tot = Number((JSON.parse(tekst) as { expires_at?: number }).expires_at);
    if (!Number.isFinite(tot) || tot <= 0) return true;
    return tot * 1000 - Date.now() < 10 * 60 * 1000;
  } catch { return true; }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest|maps-sw.js|k/|s/|m/|3d/|fonts/|.*\\.(?:svg|png|jpg|jpeg|webp|gif|ico|woff2?|ttf|map|pdf|webmanifest)$).*)",
  ],
};
