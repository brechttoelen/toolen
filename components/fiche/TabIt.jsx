'use client';

// Tabblad IT van de fiche: dezelfde weergave als het paneel van Techniek › IT, breed.
import ItOverzicht from '../maps/ItOverzicht';

export default function TabIt({ f }) {
  return <div className="pf-romp"><ItOverzicht breed plan={f.plan} items={f.items} /></div>;
}
