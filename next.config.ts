import type { NextConfig } from "next";

// Beveiligingskoppen voor alle pagina's. Deellinks (/d/...) mogen ingebed worden (inbedcode),
// al de rest niet (geen clickjacking).
const basis = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // DWG lezen (LibreDWG, WebAssembly) blijft op de server: niet bundelen, en het wasm-bestand meenemen.
  serverExternalPackages: ["@mlightcad/libredwg-web"],
  outputFileTracingIncludes: { "/api/cad/dwg": ["./node_modules/@mlightcad/libredwg-web/**/*"] },
  // sharp (±47 MB, drie Linux-varianten) niet in de serverfuncties: op Vercel optimaliseert Vercel zelf de
  // afbeeldingen en next/og (PWA-icoon) valt zonder sharp terug op resvg. Houdt elke deployment klein.
  outputFileTracingExcludes: { "*": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"] },
  // Versie van de app voor de foutmonitoring.
  env: {
    NEXT_PUBLIC_VERSIE: (process.env.VERCEL_GIT_COMMIT_SHA || "lokaal").slice(0, 7),
    // De browser heeft het adres van Supabase nodig; staat NEXT_PUBLIC_SUPABASE_URL niet in deze omgeving
    // (bv. de testomgeving), dan het gewone SUPABASE_URL. Geen geheim: het staat ook in elke aanvraag.
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || "",
  },
  // Oude paden uit FLCS Maps (/flcsmaps/...) heten in Toolen /m/... (zelfde bestanden), bv. in oude versies of PDF's.
  async redirects() {
    return [{ source: "/flcsmaps/:pad*", destination: "/m/:pad*", permanent: true }];
  },
  async headers() {
    return [
      // De Content-Security-Policy van de pagina's zet de middleware (VASTE_CSP in middleware.ts), niet deze lijst: op Vercel
      // kwam de kop van hier ook als kop van de aanvraag bij Next terecht, en Next las daar de nonce voor de scripts uit.
      // Zonder script-src erin kreeg dan geen enkel script een nonce. Hier enkel nog de paden waar de middleware niets zet.
      { source: "/((?!d/).*)", headers: [...basis, { key: "X-Frame-Options", value: "SAMEORIGIN" }] },
      { source: "/d/:pad*", headers: basis },
      { source: "/(api|b|m|3d)/:pad*", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" }] },
    ];
  },
};

export default nextConfig;
