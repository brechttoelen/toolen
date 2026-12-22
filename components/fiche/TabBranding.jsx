'use client';

// Tabblad Branding van de fiche: waar hangt wat, drukorder, opbouwfiches (zelfde als in de werkplek Branding).
// De fiche laadt geen doeken (ontwerpen); die halen we hier zoals de kaart.
import { useEffect, useMemo, useState } from 'react';
import BrandingOverzicht from '../maps/BrandingOverzicht';
import { haalBibliotheek } from '../maps/db';

export default function TabBranding({ f }) {
  const [bib, setBib] = useState(null);
  useEffect(() => { let weg = false; haalBibliotheek(f.plan.id).then((r) => { if (!weg) setBib(r.data || []); }).catch(() => { if (!weg) setBib([]); }); return () => { weg = true; }; }, [f.plan.id]);
  const elementenMap = useMemo(() => new Map([...(f.elementen || []), ...(bib || [])].map((e) => [e.id, e])), [f.elementen, bib]);
  const doeken = useMemo(() => [...elementenMap.values()].filter((e) => e.tekenwijze === 'doek'), [elementenMap]);
  if (!bib) return <div className="pf-romp"><div className="pf-stil">Ontwerpen laden…</div></div>;
  return <div className="pf-romp"><BrandingOverzicht plan={f.plan} items={f.items} elementenMap={elementenMap} doeken={doeken} lagen={f.lagen} schrijven={f.schrijven} beheerder={f.profiel?.role === 'admin'}
    kop={<><h2 style={{ margin: 0, fontSize: 22 }}>Waar hangt wat</h2><a href={`/maps/${f.plan.id}`} style={{ fontSize: 14 }}>Ontwerpen op de kaart zetten: werkplek Branding</a></>} /></div>;
}
