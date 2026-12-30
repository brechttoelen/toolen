import { opDomein } from "@/lib/bezoekerskaart";
import { pagina } from "@/lib/bezoekerspagina";

// Digitale kaarten op een eigen domein. De middleware stuurt elk adres op zo'n domein naar hier; de rest van Toolen is
// er niet te bereiken.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ host: string; pad?: string[] }> }) {
  const { host, pad = [] } = await params; const echt = (req.headers.get("host") || "").toLowerCase().split(":")[0];
  // Enkel via het domein zelf, niet via toolen.be/kd/...
  if (host !== echt) return new Response("Niet gevonden", { status: 404, headers: { "Cache-Control": "no-store" } });
  return pagina(req, (pad.length < 2 && (await opDomein(host, (pad[0] || "").toLowerCase()))) || "", true);
}
