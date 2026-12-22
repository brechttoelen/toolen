'use client';

// Tabblad Branding van de fiche: waar hangt wat, drukorder, opbouwfiches (zelfde als in de werkplek Branding).
import { useMemo } from 'react';
import BrandingOverzicht from '../maps/BrandingOverzicht';

export default function TabBranding({ f }) {
  const elementenMap = useMemo(() => new Map((f.elementen || []).map((e) => [e.id, e])), [f.elementen]);
  const doeken = useMemo(() => (f.elementen || []).filter((e) => e.tekenwijze === 'doek'), [f.elementen]);
  return <div className="pf-romp"><BrandingOverzicht plan={f.plan} items={f.items} elementenMap={elementenMap} doeken={doeken} lagen={f.lagen} schrijven={f.schrijven}
    kop={<><h2 className="t-kop" style={{ margin: 0 }}>Waar hangt wat</h2><a href={`/maps/${f.plan.id}`} style={{ fontSize: 14 }}>Ontwerpen op de kaart zetten: werkplek Branding</a></>} /></div>;
}
