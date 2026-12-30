'use client';

// Kleuren per groep instellen en toepassen op alle iconen van deze kaart.
import { useState } from 'react';
import { Schakelaar } from '../maps/paneelstijl';
import { Keuze, Kleur } from './velden';
import { groepVan, icoonDragers, kleurIn, stand } from './kleurgroep';
import { tekstIn } from './instellingen';

export default function Kleurgroepen({ inst, pas }) {
  const [open, setOpen] = useState(null); const S = stand(inst); const D = icoonDragers(inst); const in_ = (x) => groepVan(x, inst.iconen.ingroep); const { n, ...nieuw } = kleurIn(inst);
  const w = (id, v) => pas({ iconen: { kleurgroep: { [id]: { ...(inst.iconen.kleurgroep?.[id] || {}), ...v } } } });
  const lijst = (id, naam, kleur, kop) => { const L = D.filter((x) => (in_(x) || '') === id); return <div key={id || 'geen'} className={`ek-regel${open === id ? ' aan' : ''}`}><button type="button" className="hoofd" onClick={() => setOpen(open === id ? null : id)}>{kleur && <i className="ek-staal" style={{ background: kleur }} />}<span>{naam}</span><small>{L.length}</small></button>{kop?.schakel}
    {open === id && <div className="ek-regel-in">{kop?.in}{L.map((x) => <Keuze key={x.id} label={tekstIn(x.naam, inst.taal) || 'Zonder naam'} waarde={id} opties={[...S.map((g) => [g.id, g.naam]), ['', 'Eigen kleur']]} onZet={(v) => pas({ iconen: { ingroep: { [x.id]: v } } })} />)}{!L.length && <p className="ek-geen">Geen iconen in deze groep.</p>}</div>}</div>; };
  return <>{S.map((g) => lijst(g.id, g.naam, g.kleur, { schakel: <Schakelaar label="" titel={`Kleur van ${g.naam} gebruiken`} aan={g.aan} onWissel={(v) => w(g.id, { aan: v })} />, in: <Kleur label="Kleur" waarde={g.kleur} onZet={(v) => w(g.id, { kleur: v })} /> }))}{lijst('', 'Eigen kleur', null)}
    <button type="button" className={`fm-knop vol${n ? ' zwart' : ''}`} disabled={!n} onClick={() => pas(nieuw)}>{n ? `Kleuren toepassen op ${n} ${n === 1 ? 'icoon' : 'iconen'}` : 'Alle iconen hebben hun kleur'}</button></>;
}
