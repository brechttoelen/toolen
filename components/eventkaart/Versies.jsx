'use client';

// Versies van een drukkaart: wat is hier anders dan op de hoofdkaart, en alles samen exporteren.
import { useEffect, useMemo, useRef, useState } from 'react';
import Blok from '../maps/blok';
import { Knoppen } from '../maps/paneelstijl';
import { bevestig } from '../maps/dialoog';
import { metStandaard, tekstIn } from './instellingen';
import { sceneVan, useOndergrond } from './motor';
import { bestandsnaam, bewaarBestand, drukBestand } from './uitvoer';
import { tekenNaam } from './Tekenen';
import { lijstAnders, maakAnders, metAnders, metUitsnede, weerVolgen } from './versie';

const naamVan = (taal) => (x, k) => (k === 'tekening' ? tekenNaam(x, taal) : tekstIn(x?.naam, taal) || tekstIn(x?.label, taal) || tekstIn(x?.tekst, taal) || (k === 'los' ? 'Los icoon' : 'Zonder naam'));
export function Anders({ hoofd, ruw, lees, taal, onZet, onLos, onHoofd }) {
  const anders = useMemo(() => maakAnders(hoofd.instellingen, ruw), [hoofd.instellingen, ruw]); const lijst = lijstAnders(hoofd.instellingen, anders, naamVan(taal));
  const terug = (k, id = null) => onZet(k === 'uitsnede' ? metUitsnede(hoofd.instellingen, ruw, hoofd.instellingen.uitsnede) : metAnders(hoofd.instellingen, weerVolgen(anders, k, id))); const knop = (f, wat) => !lees && <button type="button" className="fm-knop klein" aria-label={`${wat} terugzetten`} onClick={f}>Terugzetten</button>;
  return (
    <Blok titel="Anders dan de hoofdkaart" teller={lijst.length || null} info={`Deze versie volgt "${hoofd.naam}". Wat je daar wijzigt, komt hier vanzelf mee. Wat je hier wijzigt, geldt enkel voor deze versie en staat in deze lijst. Met Terugzetten volgt dat onderdeel weer de hoofdkaart.`}>
      <div className="ek-anders">
        {!lijst.length && <p className="fm-sub">Nog alles zoals op {hoofd.naam}.</p>}
        {lijst.map((d) => <div key={d.k}><div className="ek-item"><span><strong>{d.naam}</strong></span>{knop(() => terug(d.k), d.naam)}</div>{d.stukken.map((s) => <div key={s.id} className="ek-item in"><span>{s.naam}</span><small>{s.wat}</small>{knop(() => terug(d.k, s.id), s.naam)}</div>)}</div>)}
      </div>
      <Knoppen><button type="button" className="fm-knop" onClick={onHoofd}>Naar de hoofdkaart</button>{!lees && lijst.length > 1 && <button type="button" className="fm-knop" onClick={async () => { if (await bevestig('Alles in deze versie weer laten volgen? Je eigen wijzigingen hier vallen weg.', { ok: 'Alles volgen' })) onZet(metAnders(hoofd.instellingen, {})); }}>Alles volgen</button>}{!lees && <button type="button" className="fm-knop" onClick={onLos}>Losmaken</button>}</Knoppen>
    </Blok>
  );
}
// Tekent één kaart buiten beeld en geeft het drukbestand terug.
function Eenblad({ kaart, alles, planNaam, setBezig, onKlaar, onFout }) {
  const inst = useMemo(() => metStandaard(kaart.instellingen), [kaart]); const grond = useOndergrond(inst); const gedaan = useRef(false);
  useEffect(() => { if (gedaan.current || (!grond.vers && !grond.fout)) return; if (grond.fout) { gedaan.current = true; onFout(new Error(`${kaart.naam}: ${grond.fout}`)); return; } if (!grond.og) return; gedaan.current = true; (async () => { try { onKlaar(await drukBestand(await sceneVan(inst, grond, alles), inst.druk, bestandsnaam(planNaam, kaart.naam), (t) => setBezig(`${kaart.naam}: ${t} tekenen`))); } catch (e) { onFout(e); } })(); }, [grond]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
export function Versies({ kaart, hoofd, versies, inst, alles, planNaam, lees, bezig, setBezig, setFout, onVersie, onKies }) {
  const [rij, setRij] = useState([]); const klaar = useRef([]); const lijst = [{ ...kaart, instellingen: inst }, ...versies];
  const stop = () => { setRij([]); setBezig(''); };
  const volgende = async (f) => {
    klaar.current.push(f); if (rij.length > 1) { setBezig(`${rij[1].naam} tekenen`); setRij(rij.slice(1)); return; }
    try { setBezig('Bestand maken'); const JSZip = (await import('jszip')).default; const zip = new JSZip(); const heb = new Set(); for (const x of klaar.current) { let n = x.naam; for (let i = 2; heb.has(n.toLowerCase()); i++) n = x.naam.replace(/\.pdf$/, ` ${i}.pdf`); heb.add(n.toLowerCase()); zip.file(n, x.blob); } bewaarBestand(await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' }), `${bestandsnaam(planNaam, kaart.naam, 'alle versies')}.zip`); } catch (e) { setFout(e?.message || String(e)); } stop();
  };
  return <>
    {!hoofd && versies.length > 0 && <><h5>Versies van deze kaart</h5>{versies.map((v) => <div key={v.id} className="ek-item"><span>{v.naam}</span><button type="button" className="fm-knop klein" onClick={() => onKies(v.id)}>Openen</button></div>)}
      <button type="button" className="fm-knop vol" disabled={!!bezig} onClick={() => { setFout(''); klaar.current = []; setBezig(`${lijst[0].naam} tekenen`); setRij(lijst); }}>Alle {lijst.length} als PDF</button></>}
    {!lees && <button type="button" className="fm-knop vol" onClick={onVersie}>{hoofd ? 'Nog een versie vanaf deze' : 'Nieuwe versie van deze kaart'}</button>}
    {rij[0] && <Eenblad key={rij[0].id} kaart={rij[0]} alles={alles} planNaam={planNaam} setBezig={setBezig} onKlaar={volgende} onFout={(e) => { setFout(e?.message || String(e)); stop(); }} />}
  </>;
}
