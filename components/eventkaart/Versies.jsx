'use client';

// Versies van een drukkaart: wat is hier anders dan op de hoofdkaart, en alles samen exporteren.
import { useMemo } from 'react';
import Blok from '../maps/blok';
import { Knoppen } from '../maps/paneelstijl';
import { bevestig } from '../maps/dialoog';
import { metStandaard, tekstIn } from './instellingen';
import { useRij } from './exportrij';
import { bestandsnaam, drukBestand } from './uitvoer';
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
export function Versies({ kaart, hoofd, versies, inst, alles, planNaam, lees, bezig, setBezig, setFout, onVersie, onKies }) {
  const { start, tekenaar } = useRij({ alles, setBezig, setFout }); const lijst = [{ ...kaart, instellingen: inst }, ...versies];
  const samen = () => start(lijst.map((k) => { const i = metStandaard(k.instellingen); return { id: k.id, naam: k.naam, inst: i, maak: (scene, stap) => drukBestand(scene, i.druk, bestandsnaam(planNaam, k.naam), stap) }; }), bestandsnaam(planNaam, kaart.naam, 'alle versies'));
  return <>
    {!hoofd && versies.length > 0 && <><h5>Versies van deze kaart</h5>{versies.map((v) => <div key={v.id} className="ek-item"><span>{v.naam}</span><button type="button" className="fm-knop klein" onClick={() => onKies(v.id)}>Openen</button></div>)}
      <button type="button" className="fm-knop vol" disabled={!!bezig} onClick={samen}>Alle {lijst.length} als PDF</button></>}
    {!lees && <button type="button" className="fm-knop vol" onClick={onVersie}>{hoofd ? 'Nog een versie vanaf deze' : 'Nieuwe versie van deze kaart'}</button>}
    {tekenaar}
  </>;
}
