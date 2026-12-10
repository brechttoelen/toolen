import { headers } from "next/headers";

// Tijdelijk: toont welke koppen van de middleware bij de pagina aankomen (geen waarden). Weg na het onderzoek.
export const dynamic = "force-dynamic";
export default async function KopProef() {
  const h = await headers();
  const heeft = (n: string) => (h.get(n) ? "ja" : "nee");
  return <pre id="kop">{`x-nonce=${heeft("x-nonce")} csp=${heeft("content-security-policy")} rapport=${heeft("content-security-policy-report-only")} lengte=${(h.get("content-security-policy") || "").length}`}</pre>;
}
