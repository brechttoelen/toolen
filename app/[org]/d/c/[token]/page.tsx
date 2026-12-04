import type { Metadata } from "next";
import ContactenDeel from "@/components/fiche/ContactenDeel";

export const metadata: Metadata = { title: "Contacten · Toolen Maps", robots: { index: false, follow: false } };

// Contactenlijst van een site, zonder login: het token van de link bewijst de toegang.
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <ContactenDeel token={token} />;
}
