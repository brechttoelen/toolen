import { pagina } from "@/lib/bezoekerspagina";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) { return pagina(req, (await params).slug.toLowerCase()); }
