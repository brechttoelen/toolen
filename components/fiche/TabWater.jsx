'use client';

// Tabblad Water van de fiche: dezelfde weergave als het paneel van de werkplek Water, breed.
import { useEffect, useMemo, useState } from 'react';
import WaterOverzicht from '../maps/WaterOverzicht';
import { laadVasteAansluitingen, vastVoorPlan } from '../maps/vasteAansluitingen';

export default function TabWater({ f }) {
  const [alle, setAlle] = useState([]);
  useEffect(() => { let weg = false; laadVasteAansluitingen().then((l) => { if (!weg) setAlle(l); }).catch(() => {}); return () => { weg = true; }; }, []);
  const vast = useMemo(() => vastVoorPlan(alle, f.plan, f.items), [alle, f.plan, f.items]);
  const elementenMap = useMemo(() => new Map((f.elementen || []).map((e) => [e.id, e])), [f.elementen]);
  return <div className="pf-romp"><WaterOverzicht breed plan={f.plan} items={f.items} vast={vast} elementenMap={elementenMap} schrijven={f.schrijven} onPlan={f.planWijzig} /></div>;
}
