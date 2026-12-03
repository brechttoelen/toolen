import MobielApp from "@/components/mobiel/MobielApp";
import { huisstijlVan } from "@/lib/huisstijlServer";
import { supabaseServer } from "@/lib/supabase/server";

export default async function Page({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const supabase = await supabaseServer(org);
  // Met de projectfiche opent de app op de Eventdag.
  const { data: o } = await supabase.from("organisaties").select("modules").eq("slug", org).maybeSingle();
  return <MobielApp huisstijl={await huisstijlVan(org)} modules={o?.modules || []} />;
}
