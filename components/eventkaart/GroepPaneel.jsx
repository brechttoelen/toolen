'use client';

// Groepen maken en vullen op de drukkaart.
import { Schakelaar, Gevaar } from '../maps/paneelstijl';
import { Keuze, Segment, Talen } from './velden';
import { groepVoorstel, nieuweGroep } from './groepen';
import { tekstIn } from './instellingen';

export const DRUKWIJZE = [['apart', 'Afzonderlijk'], ['samen', 'Samen']];
export default function Groepen({ inst, plekken, k, naamVan, zet, sel, kies, tool, setTool, talen }) {
  const G = inst.groepen || []; const w = (id, v) => zet(['groepen'], G.map((g) => (g.id === id ? { ...g, ...v } : g))); const bij = (L) => { const g = nieuweGroep(L, {}); zet(['groepen'], [...G, g]); kies(g.id); return g; };
  const heb = new Set(G.flatMap((g) => g.leden)); const vrij = plekken.filter((p) => !p.groep && !heb.has(p.sleutel)).map((p) => [p.sleutel, naamVan(p.sleutel)]).filter((x) => x[1]).sort((a, b) => a[1].localeCompare(b[1]));
  return <><Segment label="Op de drukkaart" waarde={inst.groepDruk} opties={DRUKWIJZE} onZet={(v) => zet(['groepDruk'], v)} />
    {G.map((g) => <div key={g.id} className={`ek-regel${sel === g.id ? ' aan' : ''}`}><button type="button" className="hoofd" onClick={() => kies(sel === g.id ? null : g.id)}><i className="ek-staal" style={{ background: g.kleur }} /><span>{tekstIn(g.naam, inst.taal) || 'Groep zonder naam'}</span><small>{g.leden.length}</small></button><Schakelaar label="" titel="Groep gebruiken" aan={g.aan !== false} onWissel={(v) => w(g.id, { aan: v })} />
      {sel === g.id && <div className="ek-regel-in"><Talen label="Naam" talen={talen} waarde={g.naam} plek={{ nl: 'VIP Area Hippodroom' }} onZet={(v) => w(g.id, { naam: v })} /><Segment label="Samen op druk" waarde={g.vorm} opties={[['naam', 'Icoon met naam'], ['icoon', 'Enkel icoon']]} onZet={(v) => w(g.id, { vorm: v })} />
        {g.leden.map((s) => <Schakelaar key={s} label={naamVan(s) || 'Niet meer op de kaart'} aan onWissel={() => w(g.id, { leden: g.leden.filter((x) => x !== s) })} />)}
        <button type="button" className={`fm-knop vol${tool === 'leden' ? ' zwart' : ''}`} onClick={() => setTool(tool === 'leden' ? 'kies' : 'leden')}>{tool === 'leden' ? 'Klaar met aanklikken' : 'Plekken aanklikken op de kaart'}</button>{vrij.length > 0 && <Keuze label="Of kies uit de lijst" waarde="" opties={[['', 'Plek toevoegen'], ...vrij]} onZet={(s) => s && w(g.id, { leden: [...g.leden, s] })} />}
        <Gevaar onKlik={() => { zet(['groepen'], G.filter((x) => x.id !== g.id)); kies(null); }}>Groep verwijderen</Gevaar></div>}</div>)}
    {groepVoorstel(inst, plekken, k).map((L) => <button key={L[0].sleutel} type="button" className="fm-knop vol" onClick={() => bij(L)}>Samen in een groep: {L.map((p) => naamVan(p.sleutel)).join(', ')}</button>)}
    <button type="button" className="fm-knop vol" onClick={() => { bij([]); setTool('leden'); }}>Nieuwe groep</button></>;
}
