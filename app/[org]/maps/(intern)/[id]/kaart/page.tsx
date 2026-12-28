import EventkaartScherm from "@/components/eventkaart/EventkaartScherm";
import ModuleSlot from "@/components/maps/ModuleSlot";

export const metadata = { title: "Eventkaart" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ModuleSlot module="eventkaart"><EventkaartScherm planId={id} /></ModuleSlot>;
}
