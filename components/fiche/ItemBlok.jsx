'use client';

// Blok in de eigenschappen van een item op de kaart: de bestelling waar het in zit en de leverancier
// van dit item (overschrijft de bibliotheek). De planning zelf staat in het planningsblok (PlanningBlok).
import { useEffect, useState } from 'react';
import Blok from '../maps/blok';
import { maps, foutTekst } from '../maps/db';
import { BestelBlok } from './KaartBestellingen';

export default function FicheItemBlok({ item, schrijven }) {
  const [lev, setLev] = useState([]);
  const [levId, setLevId] = useState(item.leverancier_id || '');
  const [fout, setFout] = useState('');
  useEffect(() => { setLevId(item.leverancier_id || ''); }, [item.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { maps().from('leveranciers').select('id, naam').order('naam').then((r) => setLev(r.data || [])); }, []);

  const zetLev = async (v) => {
    setLevId(v);
    // Zelfde plek als de leverancier in de eigenschappen en het materiaalscherm: velden.herkomst (op naam), plus de sleutel.
    const naam = lev.find((l) => l.id === v)?.naam || null;
    const velden = { ...(item.velden || {}) }; if (naam) velden.herkomst = naam; else delete velden.herkomst;
    const r = await maps().from('items').update({ leverancier_id: v || null, velden }).eq('id', item.id);
    if (r.error) setFout(foutTekst(r.error));
  };
  return (
    <Blok titel="Bestelling en leverancier" open={false} info="De bestelling waar dit item in zit, en de leverancier van dit item (overschrijft de bibliotheek). De planning staat in de tab Planning.">
      <BestelBlok planId={item.plan_id} items={[item]} />
      <label className="fm-veld">Leverancier van dit item
        <select value={levId} disabled={!schrijven} onChange={(e) => zetLev(e.target.value)}>
          <option value="">Zoals de bibliotheek</option>
          {lev.map((l) => <option key={l.id} value={l.id}>{l.naam}</option>)}
        </select>
      </label>
      {fout && <div className="t-melding fout">{fout}</div>}
    </Blok>
  );
}
