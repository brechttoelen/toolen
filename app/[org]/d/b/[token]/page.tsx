import type { Metadata } from "next";
import CrewBriefing from "@/components/fiche/CrewBriefing";

export const metadata: Metadata = { title: "Briefing · Toolen Maps", robots: { index: false, follow: false } };

// Briefing voor een externe partij (crewposten), zonder login: het token van de link bewijst de toegang.
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <CrewBriefing token={token} />;
}
