'use client';

// De kaart op een eigen domein zetten: invullen, stappen volgen, nakijken, en dan pas in de link en de QR-code.
import { useCallback, useEffect, useState } from 'react';
import { Knoppen, Schakelaar } from '../maps/paneelstijl';
import { kijkDomein, leesAdres, recordNaam, toonAdres } from './eigenadres';

const STAND = { kijken: 'Nakijken…', ok: 'Gekoppeld: dit domein werkt.', dns: 'Nog niet gekoppeld: er is nog geen DNS-record.', vercel: 'Het DNS-record staat er. Voeg het domein nog toe in Vercel, of wacht tot het certificaat klaar is.', onbekend: 'Nakijken lukt nu niet. Probeer het straks opnieuw.' };
const CNAME = 'cname.vercel-dns.com';
export default function DomeinPaneel({ bez, lees, online, bewaar, setFout }) {
  const [t, setT] = useState(toonAdres(bez)); const [stand, setStand] = useState(''); const aan = !!bez.instellingen?.eigenAdres; useEffect(() => { setT(toonAdres(bez)); }, [bez.domein, bez.domein_pad]); // eslint-disable-line react-hooks/exhaustive-deps
  const kijk = useCallback(async () => { if (!bez.domein) { setStand(''); return; } setStand('kijken'); setStand(await kijkDomein(bez.domein)); }, [bez.domein]); useEffect(() => { kijk(); }, [kijk]);
  const zet = async () => { const a = leesAdres(t); if (a.fout) { setFout(a.fout); return; } if (a.domein === (bez.domein || null) && a.pad === (bez.domein_pad || '')) { setT(toonAdres(bez)); return; } if (!await bewaar({ domein: a.domein, domein_pad: a.pad }, { eigenAdres: false }, aan)) setT(toonAdres(bez)); };
  const kopie = (x) => navigator.clipboard?.writeText(x);
  return <><fieldset disabled={lees}><label className="fm-veld">Eigen domein<input value={t} placeholder="map.ostend2027.com" autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setT(e.target.value)} onBlur={zet} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label></fieldset>
    {bez.domein && <>{stand && <p className={stand === 'ok' || stand === 'kijken' ? 'fm-sub' : 'ek-let'} role="status">{STAND[stand]}</p>}
      {stand && stand !== 'ok' && stand !== 'kijken' && <ol className="ek-stappen"><li>Open in Vercel het project van Toolen, kies Settings en dan Domains, en voeg <b>{bez.domein}</b> toe.</li><li>Zet bij de beheerder van het domein een DNS-record. Type <b>CNAME</b>, naam <b>{recordNaam(bez.domein)}</b>, waarde <b>{CNAME}</b>. Toont Vercel een andere waarde, neem dan die.</li><li>Wacht enkele minuten en kijk opnieuw na.</li></ol>}
      {stand && stand !== 'ok' && stand !== 'kijken' && <Knoppen><button type="button" className="fm-knop" onClick={() => kopie(bez.domein)}>Domein kopiëren</button><button type="button" className="fm-knop" onClick={() => kopie(CNAME)}>Waarde kopiëren</button></Knoppen>}
      <button type="button" className="fm-knop vol" disabled={stand === 'kijken'} onClick={kijk}>Opnieuw nakijken</button>
      {stand === 'ok' && !online && <p className="fm-sub">Zet de kaart nog online, dan is ze hier te zien.</p>}
      <Schakelaar label="Gebruiken in link en QR-code" sub={aan || stand === 'ok' ? null : 'Kan zodra het domein werkt'} aan={aan} uit={lees || (!aan && stand !== 'ok')} onWissel={(v) => bewaar({}, { eigenAdres: v }, !v)} /></>}</>;
}
