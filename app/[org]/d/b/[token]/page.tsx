import { redirect } from "next/navigation";

// Oude briefinglink van een externe partij: is nu een gewone deellink met hetzelfde token (onderdeel Crew).
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  redirect(`/d/${encodeURIComponent(token)}`);
}
