import type { NextRequest } from "next/server";
import { adminIngesteld, supabaseAdmin } from "@/lib/supabase/admin";
import { fout, foutTekst, ok } from "@/lib/server";
import { mailIngesteld, verstuur, voorbereidingMail, type VbRegel } from "@/lib/mail";
import { HOOFDDOMEIN } from "@/lib/org";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// Herinneringen voor de voorbereiding (Vercel Cron, elke ochtend). Enkel voor sites met
// instellingen.voorbereiding_herinneren = true. Per verantwoordelijke één mail:
//   - taken met een deadline binnen 3 dagen die nog geen herinnering kregen (taken.herinnerd_op);
//   - op maandag daarbij alles wat te laat is.
const DAG = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (s: string, n: number) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

type Taak = { id: string; plan_id: string; titel: string; status: string; deadline_anker: string | null; deadline_dag: number | null; wie_persoon_id: string | null; team: { p?: string | null; rol?: string }[] | null; herinnerd_op: string | null };

export async function GET(req: NextRequest) {
  const geheim = process.env.CRON_SECRET;
  if (!geheim || req.headers.get("authorization") !== `Bearer ${geheim}`) return fout("Niet toegelaten.", 401);
  if (!adminIngesteld()) return fout("De geheime sleutel van Supabase ontbreekt op de server.", 500);
  if (!mailIngesteld()) return ok({ overgeslagen: "geen maildienst" });
  const admin = supabaseAdmin();
  try {
    const { data: plannen, error: e1 } = await admin.from("plannen").select("id, naam, editie_naam, wedstrijd_van, wedstrijd_tot, organisatie_id").is("verwijderd_op", null).eq("instellingen->>voorbereiding_herinneren", "true");
    if (e1) throw e1;
    if (!plannen?.length) return ok({ mails: 0 });
    const { data: orgs } = await admin.from("organisaties").select("id, slug").in("id", [...new Set(plannen.map((p) => p.organisatie_id))]);
    const slug = new Map((orgs || []).map((o) => [o.id, o.slug]));
    const { data: taken, error: e2 } = await admin.from("taken").select("id, plan_id, titel, status, deadline_anker, deadline_dag, wie_persoon_id, team, herinnerd_op").eq("voorbereiding", true).neq("status", "klaar").not("deadline_dag", "is", null).in("plan_id", plannen.map((p) => p.id));
    if (e2) throw e2;
    const vandaag = iso(new Date(Date.now() + 3600e3)); // Brussel, ruwweg
    const maandag = new Date(`${vandaag}T12:00:00Z`).getUTCDay() === 1;
    const planMap = new Map(plannen.map((p) => [p.id, p]));
    type Groep = { binnenkort: (VbRegel & { id: string })[]; laat: VbRegel[]; plan: string };
    const per = new Map<string, Groep>();
    for (const t of (taken || []) as Taak[]) {
      const p = planMap.get(t.plan_id); const basis = t.deadline_anker === "einde" ? p?.wedstrijd_tot || p?.wedstrijd_van : p?.wedstrijd_van;
      if (!p || !basis) continue;
      const dl = plus(String(basis).slice(0, 10), Number(t.deadline_dag) || 0);
      const over = Math.round((new Date(`${dl}T00:00:00Z`).getTime() - new Date(`${vandaag}T00:00:00Z`).getTime()) / DAG);
      const wie = [t.wie_persoon_id, ...(t.team || []).filter((x) => x.rol === "verantwoordelijk" && x.p).map((x) => x.p as string)].filter(Boolean) as string[];
      const regel = { id: t.id, titel: t.titel, deadline: dl, over, plan: p.editie_naam || p.naam, status: t.status };
      for (const pid of new Set(wie)) {
        const g: Groep = per.get(pid) || { binnenkort: [], laat: [], plan: p.id }; per.set(pid, g);
        if (over >= 0 && over <= 3 && t.herinnerd_op !== vandaag && (!t.herinnerd_op || t.herinnerd_op < plus(dl, -3))) g.binnenkort.push(regel);
        else if (over < 0 && maandag) g.laat.push(regel);
      }
    }
    if (!per.size) return ok({ mails: 0 });
    const { data: personen } = await admin.from("personen").select("id, naam, email").in("id", [...per.keys()]);
    let mails = 0; const herinnerd = new Set<string>(); const fouten: string[] = [];
    for (const ps of personen || []) {
      const g = per.get(ps.id); if (!g || !ps.email || (!g.binnenkort.length && !g.laat.length)) continue;
      const p = planMap.get(g.plan)!; const s = slug.get(p.organisatie_id);
      const link = `https://${s ? `${s}.` : ""}${HOOFDDOMEIN}/maps/${p.id}/fiche?tab=planning&onderdeel=voorbereiding`;
      const m = voorbereidingMail({ naam: ps.naam, binnenkort: g.binnenkort, laat: g.laat, link });
      try { await verstuur({ aan: ps.email, naam: ps.naam, ...m }); mails++; g.binnenkort.forEach((x) => herinnerd.add(x.id)); } catch (e) { fouten.push(foutTekst(e)); }
    }
    if (herinnerd.size) await admin.from("taken").update({ herinnerd_op: vandaag }).in("id", [...herinnerd]);
    return ok({ mails, fouten: fouten.length });
  } catch (e) { return fout(foutTekst(e), 500); }
}
