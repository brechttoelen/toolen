import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isJpg, NIET_BEWAREN, standFiche, TOKEN } from "@/lib/standhouder";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type P = { params: Promise<{ token: string; rest: string[] }> };
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...NIET_BEWAREN, "Content-Type": "application/json; charset=utf-8" } });

export async function GET(_req: Request, { params }: P) {
  const { token, rest } = await params; const f = await standFiche(token); if (!f) return json({ fout: "link" }, 404);
  if (rest.length === 1 && rest[0] === "fiche.json") return json(f);
  const m = rest.length === 2 && rest[0] === "foto" && /^([0-9a-f-]{36})\.jpg$/.exec(rest[1]);
  if (m && [f.gegevens, f.voorstel].some((g) => g && (g.logo === m[1] || g.foto === m[1]))) {
    const r = await supabaseAdmin().from("standhouders").select("plan_id").eq("token", token).maybeSingle(); if (r.error || !r.data) return json({ fout: "foto" }, 404);
    const b = await supabaseAdmin().storage.from("maps").download(`${r.data.plan_id}/bezoekers/${m[1]}.jpg`); if (b.error || !b.data) return json({ fout: "foto" }, 404);
    return new Response(b.data, { headers: { ...NIET_BEWAREN, "Content-Type": "image/jpeg" } });
  }
  return json({ fout: "niets" }, 404);
}

export async function POST(req: Request, { params }: P) {
  const { token, rest } = await params; if (!TOKEN.test(token) || rest.length !== 1 || rest[0] !== "foto") return json({ fout: "niets" }, 404);
  if (Number(req.headers.get("content-length") || 0) > 2_500_000) return json({ fout: "groot" }, 413);
  const b = new Uint8Array(await req.arrayBuffer()); if (b.length > 2_500_000) return json({ fout: "groot" }, 413); if (!isJpg(b)) return json({ fout: "foto" }, 415);
  const { data: plan, error } = await supabaseAdmin().rpc("stand_foto_mag", { p_token: token }); if (error) throw new Error(error.message); if (!plan) return json({ fout: "gesloten" }, 403);
  const id = randomUUID(); const r = await supabaseAdmin().storage.from("maps").upload(`${plan}/bezoekers/${id}.jpg`, b, { contentType: "image/jpeg", cacheControl: "31536000" }); if (r.error) throw new Error(r.error.message);
  return json({ id });
}
