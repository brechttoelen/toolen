'use client';

// Paneel met de eigen lijnen en vlakken van de kaart.
import { Getal, Keuze, Kleur, Schuif, Segment, Talen, Twee } from './velden';
import { Gevaar, Knoppen, Schakelaar } from '../maps/paneelstijl';
import { LIJNSTIJLEN, VLAKSTIJLEN } from './lijnstijl';
import { HOUTKLEUR } from './hout';
import { tekstIn } from './instellingen';
import { PIJLEN, TEKENLAGEN } from './tekening';

const KAARTKLEUREN = [['groen', 'Groen'], ['strand', 'Strand'], ['nat', 'Nat strand'], ['piste', 'Piste'], ['land', 'Stad'], ['weg', 'Weg'], ['wegrand', 'Rand van de weg'], ['gebouw', 'Gebouw'], ['water', 'Water'], ['zee', 'Zee'], ['boom', 'Boom'], ['tekst', 'Donker']];
const Stalen = ({ K, waarde, onZet }) => <div className="ek-stalen" role="group" aria-label="Kleuren van de kaart">{KAARTKLEUREN.filter(([k]) => K[k]).map(([k, n]) => <button key={k} type="button" title={n} aria-label={n} aria-pressed={waarde === K[k]} className={waarde === K[k] ? 'aan' : ''} style={{ background: K[k] }} onClick={() => onZet(K[k])} />)}</div>;
const stijlen = Object.entries(LIJNSTIJLEN).map(([k, v]) => [k, v.naam]); const vlakken = Object.entries(VLAKSTIJLEN).filter(([k]) => k !== 'rijen');
export const tekenNaam = (t, taal) => tekstIn(t.naam, taal) || (t.soort === 'lijn' ? 'Lijn' : 'Vlak');

export default function Tekenen({ lijst, kies, taal, K, bezig, onKies, onZet, onLaag, onKopie, onWeg, onTeken }) {
  return <>
    {lijst.map((t, i) => { const w = (v) => onZet(t.id, v); const vlak = t.soort === 'vlak'; const rand = vlak && t.vlakStijl === 'rand'; return <div key={t.id} className={`ek-regel${kies === t.id ? ' aan' : ''}`}><button type="button" className="hoofd" onClick={() => onKies(kies === t.id ? null : t.id)}><i className="ek-staal" style={vlak ? { background: rand ? '#fff' : t.vul, borderColor: t.dikte > 0 ? t.lijn : undefined } : { height: 4, background: t.lijn, border: 0 }} /><span>{tekenNaam(t, taal)}</span></button><Schakelaar label="" titel="Tonen" aan={t.aan !== false} onWissel={(v) => w({ aan: v })} />
      {kies === t.id && <div className="ek-regel-in">
        {vlak && <><Keuze label="Vulling" waarde={t.vlakStijl} opties={vlakken} onZet={(v) => w({ vlakStijl: v, ...(v === 'hout' ? { vul: HOUTKLEUR } : {}) })} />{!rand && <><Kleur label="Vlak" waarde={t.vul} onZet={(v) => w({ vul: v })} /><Stalen K={K} waarde={t.vul} onZet={(v) => w({ vul: v })} /></>}{['gearceerd', 'plat'].includes(t.vlakStijl) && <Kleur label={t.vlakStijl === 'plat' ? 'Rijen' : 'Arcering'} waarde={t.arceerKleur} onZet={(v) => w({ arceerKleur: v })} />}{t.vlakStijl === 'hout' && <Twee><Getal label="Plankbreedte" eenheid="mm" min={0.3} max={6} stap={0.1} waarde={t.plank || 0.9} onZet={(v) => w({ plank: v })} /></Twee>}</>}
        <Kleur label={vlak ? 'Rand' : 'Lijn'} waarde={t.lijn} onZet={(v) => w({ lijn: v, ...(vlak && !(t.dikte > 0) ? { dikte: 0.4 } : {}) })} />{!vlak && <Stalen K={K} waarde={t.lijn} onZet={(v) => w({ lijn: v })} />}
        <Twee><Getal label={vlak ? 'Randdikte' : 'Dikte'} eenheid="mm" min={vlak ? 0 : 0.05} max={60} stap={0.1} waarde={t.dikte} onZet={(v) => w({ dikte: v })} />{!vlak && <Getal label="Buitenrand" eenheid="mm" min={0} max={10} stap={0.1} waarde={t.rand || 0} onZet={(v) => w({ rand: v })} />}</Twee>{!vlak && t.rand > 0 && <Kleur label="Buitenrand" waarde={t.randKleur} onZet={(v) => w({ randKleur: v })} />}
        {(!vlak || t.dikte > 0) && <Keuze label="Lijnstijl" waarde={t.lijnStijl} opties={stijlen} onZet={(v) => w({ lijnStijl: v })} />}{!vlak && <Keuze label="Pijlpunt" waarde={t.pijl} opties={Object.entries(PIJLEN)} onZet={(v) => w({ pijl: v })} />}
        <Schakelaar label="Vloeiend" sub="Ronde bochten door je punten" aan={!!t.glad} onWissel={(v) => w({ glad: v })} /><Schuif label="Doorzichtig" waarde={Math.round(100 - (t.dekking ?? 1) * 100)} onZet={(v) => w({ dekking: (100 - v) / 100 })} />
        <span className="ek-kopje">Hoogte op de kaart</span><Segment label="Hoogte op de kaart" waarde={t.laag} opties={Object.entries(TEKENLAGEN)} onZet={(v) => w({ laag: v })} /><Knoppen><button type="button" className="fm-knop" disabled={i === lijst.length - 1} onClick={() => onLaag(t.id, 1)}>Naar voor</button><button type="button" className="fm-knop" disabled={!i} onClick={() => onLaag(t.id, -1)}>Naar achter</button><button type="button" className="fm-knop" onClick={() => onKopie(t)}>Kopie</button></Knoppen>
        <Talen label="Naam" waarde={t.naam} onZet={(v) => w({ naam: v })} /><Schakelaar label="In de legende" sub={tekstIn(t.naam, taal) ? '' : 'Geef eerst een naam'} aan={!!t.legende} onWissel={(v) => w({ legende: v })} /><Schakelaar label="Ook op de digitale kaarten" aan={t.digitaal !== false} onWissel={(v) => w({ digitaal: v })} />{vlak && t.digitaal !== false && tekstIn(t.naam, taal) && <Schakelaar label="Zoekbaar" sub="Bezoekers vinden dit vlak op zijn naam" aan={t.zoekbaar !== false} onWissel={(v) => w({ zoekbaar: v })} />}<Gevaar onKlik={() => onWeg(t.id)}>Verwijderen</Gevaar></div>}</div>; })}
    <Knoppen><button type="button" className={`fm-knop${bezig === 'lijn' ? ' zwart' : ''}`} onClick={() => onTeken('lijn')}>Lijn tekenen</button><button type="button" className={`fm-knop${bezig === 'vlak' ? ' zwart' : ''}`} onClick={() => onTeken('vlak')}>Vlak tekenen</button></Knoppen>
  </>;
}
